import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource, EntityManager, EntityTarget, FindOptionsWhere, ObjectLiteral } from 'typeorm';
import { ERROR_CODES, PERMISSIONS } from '@app/common-dto';
import { TrashItem } from './trash-item.entity';

export const TRASH_OPTIONS = Symbol('TRASH_OPTIONS');

export interface TrashModuleOptions {
  /** Duong dan controller, vd 'trash/crm' (Gateway chuyen /api/v1/trash/crm toi service nay). */
  path: string;
  /** So ngay giu trong thung rac truoc khi tu xoa han (mac dinh TRASH_RETENTION_DAYS hoac 30). */
  retentionDays?: number;
}

export interface TrashCaller {
  userId: string;
  permissions: string[];
}

/** Cach khoi phuc/xoa han 1 loai du lieu - service dang ky trong onModuleInit. */
export interface TrashHandler {
  restore(manager: EntityManager, item: TrashItem, actorId: string): Promise<void>;
  /** Don tai nguyen ngoai CSDL khi xoa han (vd tep MinIO); tuy chon. */
  purge?(item: TrashItem): Promise<void>;
}

export interface TrashRecordInput {
  organizationId: string;
  entityType: string;
  entityId: string;
  title: string;
  snapshot: Record<string, unknown>;
  deletedBy: string | null;
}

const HOUR_MS = 3_600_000;

/**
 * 10/12/2026: thung rac dung chung. Nguoi co TRASH_MANAGE xem/khoi phuc/xoa han moi muc cua to chuc; nguoi khac chi
 * xem va khoi phuc muc chinh minh xoa. Moi gio tu xoa han cac muc qua han giu.
 */
@Injectable()
export class TrashService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TrashService.name);
  private readonly handlers = new Map<string, TrashHandler>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly dataSource: DataSource,
    @Inject(TRASH_OPTIONS) private readonly options: TrashModuleOptions,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.purgeExpired().catch((err: Error) => this.logger.warn(`Xoa han muc qua han that bai: ${err.message}`)), HOUR_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  register(entityType: string, handler: TrashHandler): void {
    this.handlers.set(entityType, handler);
  }

  get retentionDays(): number {
    const fromEnv = Number(process.env.TRASH_RETENTION_DAYS);
    return this.options.retentionDays ?? (Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : 30);
  }

  /** Ghi vao thung rac trong giao dich dang xoa (cung commit/rollback voi viec xoa). */
  async record(manager: EntityManager, input: TrashRecordInput): Promise<void> {
    await manager.save(
      manager.create(TrashItem, {
        ...input,
        title: input.title.slice(0, 300),
        snapshot: JSON.parse(JSON.stringify(input.snapshot)) as Record<string, unknown>,
        purgeAfter: new Date(Date.now() + this.retentionDays * 24 * HOUR_MS),
        status: 'IN_TRASH',
      }),
    );
  }

  async list(organizationId: string, caller: TrashCaller, query: { status?: string; type?: string }): Promise<Array<Omit<TrashItem, 'snapshot'>>> {
    const where: FindOptionsWhere<TrashItem> = { organizationId };
    if (!this.canManage(caller)) where.deletedBy = caller.userId;
    if (query.type) where.entityType = query.type;
    if (query.status === 'IN_TRASH' || query.status === 'RESTORED' || query.status === 'PURGED') where.status = query.status;
    const rows = await this.dataSource.getRepository(TrashItem).find({ where, order: { deletedAt: 'DESC' }, take: 500 });
    return rows.map(({ snapshot: _snapshot, ...rest }) => rest);
  }

  async restore(organizationId: string, id: string, caller: TrashCaller): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const item = await this.itemOrFail(manager, organizationId, id, caller);
      const handler = this.handlers.get(item.entityType);
      if (!handler || !item.snapshot) throw new BadRequestException({ message: 'Không khôi phục được loại dữ liệu này', errorCode: ERROR_CODES.TRASH_RESTORE_FAILED, errorParams: { detail: item.entityType } });
      try {
        await handler.restore(manager, item, caller.userId);
      } catch (err) {
        if ((err as { code?: string }).code === '23505') {
          throw new ConflictException({ message: 'Đã có dữ liệu trùng (mã, tên...) - đổi hoặc xoá dữ liệu trùng rồi khôi phục lại', errorCode: ERROR_CODES.TRASH_RESTORE_FAILED, errorParams: { detail: 'duplicate' } });
        }
        if ((err as { code?: string }).code === '23503') {
          throw new ConflictException({ message: 'Dữ liệu cha (dự án, thư mục, khách hàng...) không còn - khôi phục dữ liệu cha trước', errorCode: ERROR_CODES.TRASH_RESTORE_FAILED, errorParams: { detail: 'parent' } });
        }
        throw err;
      }
      await manager.update(TrashItem, { id }, { status: 'RESTORED', restoredBy: caller.userId, finishedAt: new Date(), snapshot: null });
    });
  }

  async purge(organizationId: string, id: string, caller: TrashCaller): Promise<void> {
    if (!this.canManage(caller)) throw new ForbiddenException({ message: 'Chỉ người quản lý thùng rác được xoá hẳn', errorCode: ERROR_CODES.TRASH_PURGE_FORBIDDEN });
    const item = await this.dataSource.transaction((manager) => this.itemOrFail(manager, organizationId, id, caller));
    await this.purgeItem(item);
  }

  async purgeExpired(): Promise<number> {
    const expired = await this.dataSource.getRepository(TrashItem).createQueryBuilder('t').where('t.status = :status', { status: 'IN_TRASH' }).andWhere('t.purge_after < now()').take(200).getMany();
    for (const item of expired) await this.purgeItem(item);
    return expired.length;
  }

  private async purgeItem(item: TrashItem): Promise<void> {
    await this.handlers.get(item.entityType)?.purge?.(item);
    await this.dataSource.getRepository(TrashItem).update({ id: item.id, status: 'IN_TRASH' }, { status: 'PURGED', finishedAt: new Date(), snapshot: null });
  }

  private canManage(caller: TrashCaller): boolean {
    return caller.permissions.includes(PERMISSIONS.TRASH_MANAGE);
  }

  private async itemOrFail(manager: EntityManager, organizationId: string, id: string, caller: TrashCaller): Promise<TrashItem> {
    const item = await manager.findOne(TrashItem, { where: { id, organizationId, status: 'IN_TRASH' }, lock: { mode: 'pessimistic_write' } });
    if (!item || (!this.canManage(caller) && item.deletedBy !== caller.userId)) {
      throw new NotFoundException({ message: 'Không tìm thấy mục trong thùng rác', errorCode: ERROR_CODES.TRASH_ITEM_NOT_FOUND });
    }
    return item;
  }
}

/** 10/12/2026: tien ich chup/ghi lai cac dong (giu nguyen id) cho TrashHandler. */
export async function snapshotRows<T extends ObjectLiteral>(manager: EntityManager, entity: EntityTarget<T>, where: FindOptionsWhere<T> | FindOptionsWhere<T>[]): Promise<T[]> {
  return manager.find(entity, { where });
}

export async function restoreRows<T extends ObjectLiteral>(manager: EntityManager, entity: EntityTarget<T>, rows: unknown): Promise<void> {
  if (Array.isArray(rows) && rows.length > 0) await manager.insert(entity, rows as T[]);
}
