import { NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { AuthContext, DataScope, DomainEvent, ERROR_CODES, EVENT_TYPES, resolveDataScope, scopeDepartmentIds } from '@app/common-dto';
import { DimUser } from '../entities/dim-user.entity';

/**
 * 26/10/2026: logic thuan cua read-model dim_user (tach khoi KafkaJS de unit test doc lap) - xem
 * DimUser va UserDirectoryConsumer. Moi su kien IAM duoc ap dung theo kieu "gia tri moi nhat thang"
 * (upsert theo userId) nen phat lai bao nhieu lan cung an toan - IAM Service tu phat lai
 * USER_DEPARTMENT_CHANGED cho MOI user moi lan khoi dong (UserDepartmentSyncService), chinh co che
 * tu lanh (self-heal) cua bang nay neu tung lech pha.
 *
 * DO TRE (chap nhan duoc o quy mo do an): doi phong ban ben IAM chi phan anh vao day sau khi
 * outbox -> Kafka -> consumer xu ly (vai giay); ban ghi thuoc phong ban cu se hien voi Manager cu
 * cho toi luc do.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asUuid(value: unknown): string | null {
  return typeof value === 'string' && UUID_RE.test(value) ? value : null;
}

/** Tra ve true neu su kien thuoc nhom duoc ap dung (de test/ghi log), false neu bo qua. */
export async function applyDirectoryEvent(dataSource: DataSource, event: DomainEvent): Promise<boolean> {
  const payload = (event?.payload ?? {}) as Record<string, unknown>;
  const userId = asUuid(payload.userId);
  const organizationId = asUuid(event?.organizationId);
  if (!userId || !organizationId) return false;

  const repo = dataSource.getRepository(DimUser);
  if (event.eventType === EVENT_TYPES.USER_REGISTERED || event.eventType === EVENT_TYPES.USER_DEPARTMENT_CHANGED) {
    await repo.upsert({ userId, organizationId, departmentId: asUuid(payload.departmentId), updatedAt: new Date() }, ['userId']);
    return true;
  }
  if (event.eventType === EVENT_TYPES.USER_DELETED) {
    await repo.delete({ userId, organizationId });
    return true;
  }
  return false;
}

/** Parse 1 message Kafka tho; JSON hong bi bo qua (khong rethrow - retry cung message khong bao gio thanh cong). */
export async function handleDirectoryMessage(dataSource: DataSource, raw: Buffer | null): Promise<boolean> {
  if (!raw) return false;
  let event: DomainEvent;
  try {
    event = JSON.parse(raw.toString()) as DomainEvent;
  } catch {
    return false;
  }
  return applyDirectoryEvent(dataSource, event);
}

/**
 * Ngu canh nguoi goi cho pham vi xem (lay tu JWT qua AuthContext).
 * 08/12/2026: pham vi gan vao VAI TRO (dataScope) kem danh sach phong ban trong pham vi (departmentIds =
 * phong cua minh + phong minh quan ly + cac phong con) - bo cach suy pham vi tu 1 quyen rieng cua module.
 */
export interface ScopeCaller {
  userId: string;
  permissions: string[];
  departmentId: string | null;
  dataScope?: DataScope;
  departmentIds?: string[];
}

export function toScopeCaller(ctx: AuthContext): ScopeCaller {
  return {
    userId: ctx.userId,
    permissions: ctx.permissions ?? [],
    departmentId: ctx.departmentId ?? null,
    dataScope: ctx.dataScope,
    departmentIds: ctx.departmentIds ?? [],
  };
}

/**
 * 29/11/2026: chan giao Task, them thanh vien va dat nguoi phu trach du an la nguoi NGOAI to chuc.
 * Truoc day khong kiem tra duoc vi Project-Task Service khong doc DB cua IAM Service; tu 26/10/2026
 * bang dim_user da co organization_id cua moi user. Nguoi vua tao ben IAM chi co mat o day sau vai
 * giay (xem DO TRE o tren) - giao viec ngay trong khoang do nhan 404 USER_NOT_FOUND, thu lai la duoc.
 */
export async function assertOrganizationUser(dataSource: DataSource, organizationId: string, userId: string): Promise<void> {
  const found = await dataSource.getRepository(DimUser).exists({ where: { organizationId, userId } });
  if (!found) throw new NotFoundException({ message: 'Khong tim thay nguoi dung', errorCode: ERROR_CODES.USER_NOT_FOUND });
}

/** Danh sach userId HIEN dang thuoc cac phong ban cho truoc - dung cho pham vi 'department'. */
export async function listDepartmentUserIds(
  dataSource: DataSource,
  organizationId: string,
  departmentIds: string[],
): Promise<string[]> {
  if (departmentIds.length === 0) return [];
  const rows = await dataSource
    .getRepository(DimUser)
    .find({ where: { organizationId, departmentId: In(departmentIds) }, select: ['userId'] });
  return rows.map((row) => row.userId);
}

/**
 * Tap nguoi dung "dai dien" cho pham vi xem cua nguoi goi (resolveDataScope, @app/common-dto):
 * null = khong gioi han (toan doanh nghiep); [userId] = chi chinh minh; [userId + thanh vien cac phong
 * trong pham vi] = pham vi phong ban. 08/12/2026: nhan thang ScopeCaller, pham vi lay tu vai tro.
 */
export async function resolveScopeUserIds(
  dataSource: DataSource,
  organizationId: string,
  caller: ScopeCaller,
): Promise<string[] | null> {
  const scope = resolveDataScope(caller);
  if (scope === 'organization') return null;
  if (scope === 'self') return [caller.userId];
  const members = await listDepartmentUserIds(dataSource, organizationId, scopeDepartmentIds(caller));
  return Array.from(new Set([caller.userId, ...members]));
}
