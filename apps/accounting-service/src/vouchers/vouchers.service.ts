// 10/12/2026: thung rac dung chung.
import { TrashService } from '@app/common-guard';
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In } from 'typeorm';
import { ERROR_CODES, PaginatedResponse, paginate } from '@app/common-dto';
import { Voucher, VoucherSource } from '../entities/voucher.entity';
import { VoucherLine } from '../entities/voucher-line.entity';
import { LedgerEntry } from '../entities/ledger-entry.entity';
import { Partner } from '../entities/partner.entity';
import { ChartService } from '../chart/chart.service';
import { EntryLineInput, NormalizedLine, VOUCHER_PREFIX, VoucherType, ledgerRows, normalizeLines, roundMoney } from '../ledger/ledger-rules';
import { assertPeriodOpen, lockLedger, nextSequence, notFound, voucherInvalid } from '../common/ledger-support';
import { CreateVoucherDto, UpdateVoucherDto, VoucherQueryDto } from './dto/vouchers.dto';

export interface SystemVoucherInput {
  type: VoucherType;
  date: string;
  description: string;
  partnerId?: string | null;
  source: VoucherSource;
  sourceRef?: string | null;
  invoiceId?: string | null;
  lines: EntryLineInput[];
  createdBy?: string | null;
  /** true: ghi so ngay (hoa don, ket chuyen); false: de cho ke toan duyet (chung tu tu dong). */
  post: boolean;
}

/**
 * 10/12/2026: chung tu ke toan. Ghi so = kiem tra lai dinh khoan, kiem tra ky con mo, cap so chung tu va sinh dong
 * so cai - tat ca trong 1 giao dich co khoa so cai cua to chuc. Huy chung tu da ghi so: xoa dong so cai, giu chung tu
 * o trang thai VOID de con dau vet.
 */
@Injectable()
export class VouchersService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly chartService: ChartService,
    // 10/12/2026: thung rac - xem trash/accounting-trash.ts.
    private readonly trashService?: TrashService,
  ) {}

  async list(organizationId: string, query: VoucherQueryDto): Promise<PaginatedResponse<Voucher>> {
    const qb = this.dataSource.getRepository(Voucher).createQueryBuilder('v').where('v.organization_id = :organizationId', { organizationId });
    if (query.status) qb.andWhere('v.status = :status', { status: query.status });
    if (query.type) qb.andWhere('v.type = :type', { type: query.type });
    if (query.origin === 'manual') qb.andWhere(`v.source = 'MANUAL'`);
    if (query.origin === 'auto') qb.andWhere(`v.source <> 'MANUAL'`);
    if (query.from) qb.andWhere('v.voucher_date >= :from', { from: query.from });
    if (query.to) qb.andWhere('v.voucher_date <= :to', { to: query.to });
    if (query.q?.trim()) {
      const q = `%${query.q.trim().replace(/[\\%_]/g, '\\$&')}%`;
      qb.andWhere(new Brackets((w) => w.where('v.description ILIKE :q', { q }).orWhere('v.number ILIKE :q', { q })));
    }
    qb.orderBy('v.voucher_date', 'DESC').addOrderBy('v.created_at', 'DESC').skip((query.page - 1) * query.limit).take(query.limit);
    const [data, total] = await qb.getManyAndCount();
    return paginate(data, total, query.page, query.limit);
  }

  async get(organizationId: string, id: string, manager: EntityManager = this.dataSource.manager): Promise<Voucher> {
    const voucher = await manager.findOne(Voucher, { where: { id, organizationId }, relations: { lines: true } });
    if (!voucher) throw notFound(ERROR_CODES.ACCOUNTING_VOUCHER_NOT_FOUND, 'Không tìm thấy chứng từ');
    voucher.lines.sort((x, y) => x.lineNo - y.lineNo);
    return voucher;
  }

  /** Kiem tra dinh khoan theo danh muc hien tai va doi tuong cong no thuoc to chuc. */
  private async normalize(manager: EntityManager, organizationId: string, type: VoucherType, lines: EntryLineInput[], partnerId: string | null): Promise<NormalizedLine[]> {
    const chart = await this.chartService.chartIndex(organizationId, manager);
    const result = normalizeLines(type, lines, chart, partnerId);
    if ('error' in result) throw voucherInvalid(result.error);
    const partnerIds = [...new Set([partnerId, ...result.lines.flatMap((l) => [l.debitPartnerId, l.creditPartnerId])].filter((x): x is string => !!x))];
    if (partnerIds.length > 0) {
      const found = await manager.count(Partner, { where: { organizationId, id: In(partnerIds) } });
      if (found !== partnerIds.length) throw voucherInvalid('đối tượng công nợ không thuộc doanh nghiệp');
    }
    return result.lines;
  }

  private async assertInvoice(manager: EntityManager, organizationId: string, invoiceId: string | null | undefined): Promise<void> {
    if (!invoiceId) return;
    const rows: unknown[] = await manager.query(`SELECT 1 FROM invoices WHERE id = $1 AND organization_id = $2 AND status = 'ISSUED'`, [invoiceId, organizationId]);
    if (rows.length === 0) throw voucherInvalid('hoá đơn được thanh toán không tồn tại hoặc chưa phát hành');
  }

  private toLineEntities(lines: NormalizedLine[]): Partial<VoucherLine>[] {
    return lines.map((l) => ({
      lineNo: l.lineNo,
      debitAccount: l.debitAccount,
      creditAccount: l.creditAccount,
      amount: l.amount,
      debitPartnerId: l.debitPartnerId,
      creditPartnerId: l.creditPartnerId,
      description: l.description,
    }));
  }

  async create(organizationId: string, dto: CreateVoucherDto, userId: string): Promise<Voucher> {
    const id = await this.dataSource.transaction(async (manager) => {
      const lines = await this.normalize(manager, organizationId, dto.type, dto.lines, dto.partnerId ?? null);
      await this.assertInvoice(manager, organizationId, dto.invoiceId);
      const voucher = await manager.save(
        manager.create(Voucher, {
          organizationId,
          type: dto.type,
          voucherDate: dto.date,
          description: dto.description.trim(),
          partnerId: dto.partnerId ?? null,
          invoiceId: dto.invoiceId ?? null,
          source: 'MANUAL',
          status: 'DRAFT',
          totalAmount: roundMoney(lines.reduce((s, l) => s + l.amount, 0)),
          createdBy: userId,
          lines: this.toLineEntities(lines) as VoucherLine[],
        }),
      );
      if (dto.post) await this.postInTx(manager, organizationId, voucher.id, userId);
      return voucher.id;
    });
    return this.get(organizationId, id);
  }

  async update(organizationId: string, id: string, dto: UpdateVoucherDto, userId: string): Promise<Voucher> {
    await this.dataSource.transaction(async (manager) => {
      const voucher = await this.get(organizationId, id, manager);
      if (voucher.status !== 'DRAFT') throw this.notDraft();
      const lines = await this.normalize(manager, organizationId, dto.type, dto.lines, dto.partnerId ?? null);
      await this.assertInvoice(manager, organizationId, dto.invoiceId);
      await manager.delete(VoucherLine, { voucherId: id });
      await manager.update(Voucher, { id }, {
        type: dto.type,
        voucherDate: dto.date,
        description: dto.description.trim(),
        partnerId: dto.partnerId ?? null,
        invoiceId: dto.invoiceId ?? null,
        totalAmount: roundMoney(lines.reduce((s, l) => s + l.amount, 0)),
      });
      await manager.insert(VoucherLine, this.toLineEntities(lines).map((l) => ({ ...l, voucherId: id })));
      if (dto.post) await this.postInTx(manager, organizationId, id, userId);
    });
    return this.get(organizationId, id);
  }

  async post(organizationId: string, id: string, userId: string): Promise<Voucher> {
    await this.dataSource.transaction((manager) => this.postInTx(manager, organizationId, id, userId));
    return this.get(organizationId, id);
  }

  /** Ghi so trong giao dich cua noi goi (dung chung cho chung tu nhap tay, hoa don, chung tu tu dong, ket chuyen). */
  async postInTx(manager: EntityManager, organizationId: string, id: string, userId: string | null): Promise<void> {
    await lockLedger(manager, organizationId);
    const voucher = await this.get(organizationId, id, manager);
    if (voucher.status !== 'DRAFT') throw this.notDraft();
    const lines = await this.normalize(manager, organizationId, voucher.type, voucher.lines, voucher.partnerId);
    await assertPeriodOpen(manager, organizationId, voucher.voucherDate);
    const year = Number(voucher.voucherDate.slice(0, 4));
    const prefix = VOUCHER_PREFIX[voucher.type];
    const seq = await nextSequence(manager, organizationId, prefix, year);
    const kind = voucher.type === 'CLOSING' ? 'CLOSING' : 'NORMAL';
    await manager.insert(
      LedgerEntry,
      ledgerRows(lines).map((row) => ({ ...row, organizationId, voucherId: id, entryDate: voucher.voucherDate, kind })),
    );
    await manager.update(Voucher, { id }, {
      status: 'POSTED',
      number: `${prefix}${year}-${String(seq).padStart(4, '0')}`,
      postedBy: userId,
      postedAt: new Date(),
    });
  }

  async voidVoucher(organizationId: string, id: string, reason: string, userId: string): Promise<Voucher> {
    await this.dataSource.transaction((manager) => this.voidInTx(manager, organizationId, id, reason, userId, false));
    return this.get(organizationId, id);
  }

  /** `allowClosing` chi cho mo lai ky (huy but toan ket chuyen). */
  async voidInTx(manager: EntityManager, organizationId: string, id: string, reason: string, userId: string, allowClosing: boolean): Promise<void> {
    await lockLedger(manager, organizationId);
    const voucher = await this.get(organizationId, id, manager);
    if (voucher.status !== 'POSTED') {
      throw new ConflictException({ message: 'Chỉ huỷ được chứng từ đã ghi sổ', errorCode: ERROR_CODES.ACCOUNTING_VOUCHER_NOT_POSTED });
    }
    if (voucher.type === 'CLOSING' && !allowClosing) throw voucherInvalid('bút toán kết chuyển chỉ huỷ được bằng cách mở lại kỳ');
    if (voucher.source === 'INVOICE' && !allowClosing) throw voucherInvalid('chứng từ của hoá đơn chỉ huỷ được bằng cách huỷ hoá đơn');
    await assertPeriodOpen(manager, organizationId, voucher.voucherDate);
    await manager.delete(LedgerEntry, { voucherId: id });
    await manager.update(Voucher, { id }, { status: 'VOID', voidedBy: userId, voidedAt: new Date(), voidReason: reason.trim() });
  }

  /** Xoa chung tu nhap; chung tu tu dong chuyen sang DISMISSED de khong bi sinh lai tu cung su kien. */
  async remove(organizationId: string, id: string, actorId: string | null = null): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const voucher = await this.get(organizationId, id, manager);
      if (voucher.status !== 'DRAFT') throw this.notDraft();
      // 10/12/2026: ca hai deu vao thung rac - ban nhap tay chup kem dong dinh khoan; ban tu sinh khoi phuc thi tro lai nhap.
      const { lines, ...row } = voucher as Voucher & { lines?: VoucherLine[] };
      const title = voucher.description || voucher.type;
      if (voucher.source === 'MANUAL') {
        const voucherLines = lines ?? (await manager.find(VoucherLine, { where: { voucherId: id } }));
        await this.trashService?.record(manager, { organizationId, entityType: 'voucher', entityId: id, title, snapshot: { voucher: row, lines: voucherLines }, deletedBy: actorId });
        await manager.delete(Voucher, { id });
      } else {
        await this.trashService?.record(manager, { organizationId, entityType: 'voucher_dismissed', entityId: id, title, snapshot: {}, deletedBy: actorId });
        await manager.update(Voucher, { id }, { status: 'DISMISSED' });
      }
    });
  }

  /**
   * Tao chung tu do he thong sinh (hoa don, kho, CRM, luong, ngan hang, ket chuyen). Idempotent theo
   * (source, sourceRef): su kien Kafka gui lai thi tra ve chung tu da co.
   */
  async createSystemVoucher(manager: EntityManager, organizationId: string, input: SystemVoucherInput): Promise<Voucher> {
    if (input.sourceRef) {
      const existing = await manager.findOne(Voucher, { where: { organizationId, source: input.source, sourceRef: input.sourceRef } });
      if (existing) return existing;
    }
    const lines = await this.normalize(manager, organizationId, input.type, input.lines, input.partnerId ?? null);
    const voucher = await manager.save(
      manager.create(Voucher, {
        organizationId,
        type: input.type,
        voucherDate: input.date,
        description: input.description.slice(0, 500),
        partnerId: input.partnerId ?? null,
        invoiceId: input.invoiceId ?? null,
        source: input.source,
        sourceRef: input.sourceRef ?? null,
        status: 'DRAFT',
        totalAmount: roundMoney(lines.reduce((s, l) => s + l.amount, 0)),
        createdBy: input.createdBy ?? null,
        lines: this.toLineEntities(lines) as VoucherLine[],
      }),
    );
    if (input.post) await this.postInTx(manager, organizationId, voucher.id, input.createdBy ?? null);
    return voucher;
  }

  private notDraft(): ConflictException {
    return new ConflictException({ message: 'Chỉ sửa, ghi sổ hoặc xoá được chứng từ nháp', errorCode: ERROR_CODES.ACCOUNTING_VOUCHER_NOT_DRAFT });
  }
}
