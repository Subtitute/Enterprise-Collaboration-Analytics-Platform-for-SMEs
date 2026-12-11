// 10/12/2026: thung rac dung chung.
import { TrashService } from '@app/common-guard';
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ERROR_CODES, PaginatedResponse, paginate } from '@app/common-dto';
import { Invoice, InvoiceLine, InvoiceSource } from '../entities/invoice.entity';
import { ChartService } from '../chart/chart.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { EntryLineInput } from '../ledger/ledger-rules';
import { invalid, lockLedger, nextSequence, notFound } from '../common/ledger-support';
import { CreateInvoiceDto, InvoiceQueryDto, UpdateInvoiceDto } from './dto/invoices.dto';
import { formatInvoiceNumber, invoiceTotals } from './invoice-math';

export interface InvoiceView extends Invoice {
  displayNumber: string | null;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID' | null;
}

/**
 * 10/12/2026: hoa don ban hang. Nhap -> phat hanh (cap so, ghi so chung tu ban hang SALES nguon INVOICE) -> huy (huy
 * chung tu, chi khi ky con mo va chua co phieu thu gan voi hoa don). Da thu = tong phieu thu/bao co da ghi so co
 * invoice_id tro toi hoa don.
 */
@Injectable()
export class InvoicesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly chartService: ChartService,
    private readonly vouchersService: VouchersService,
    // 10/12/2026: thung rac - xem trash/accounting-trash.ts.
    private readonly trashService?: TrashService,
  ) {}

  private async paidAmounts(manager: EntityManager, organizationId: string, ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows: Array<{ invoice_id: string; paid: string }> = await manager.query(
      `SELECT invoice_id, SUM(total_amount) AS paid FROM vouchers
       WHERE organization_id = $1 AND status = 'POSTED' AND invoice_id = ANY($2) GROUP BY invoice_id`,
      [organizationId, ids],
    );
    return new Map(rows.map((r) => [r.invoice_id, Number(r.paid)]));
  }

  private view(invoice: Invoice, paid: number): InvoiceView {
    const paymentStatus = invoice.status !== 'ISSUED' ? null : paid >= invoice.total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';
    return { ...invoice, displayNumber: formatInvoiceNumber(invoice.series, invoice.number), paidAmount: paid, paymentStatus };
  }

  async list(organizationId: string, query: InvoiceQueryDto): Promise<PaginatedResponse<InvoiceView>> {
    const qb = this.dataSource.getRepository(Invoice).createQueryBuilder('i').where('i.organization_id = :organizationId', { organizationId });
    if (query.status) qb.andWhere('i.status = :status', { status: query.status });
    if (query.origin === 'manual') qb.andWhere(`i.source = 'MANUAL'`);
    if (query.origin === 'auto') qb.andWhere(`i.source <> 'MANUAL'`);
    if (query.partnerId) qb.andWhere('i.partner_id = :partnerId', { partnerId: query.partnerId });
    if (query.from) qb.andWhere('i.invoice_date >= :from', { from: query.from });
    if (query.to) qb.andWhere('i.invoice_date <= :to', { to: query.to });
    qb.orderBy('i.invoice_date', 'DESC').addOrderBy('i.created_at', 'DESC').skip((query.page - 1) * query.limit).take(query.limit);
    const [rows, total] = await qb.getManyAndCount();
    const paid = await this.paidAmounts(this.dataSource.manager, organizationId, rows.map((r) => r.id));
    return paginate(rows.map((r) => this.view(r, paid.get(r.id) ?? 0)), total, query.page, query.limit);
  }

  async get(organizationId: string, id: string, manager: EntityManager = this.dataSource.manager): Promise<InvoiceView> {
    const invoice = await manager.findOne(Invoice, { where: { id, organizationId } });
    if (!invoice) throw notFound(ERROR_CODES.ACCOUNTING_INVOICE_NOT_FOUND, 'Không tìm thấy hoá đơn');
    const paid = await this.paidAmounts(manager, organizationId, [id]);
    return this.view(invoice, paid.get(id) ?? 0);
  }

  private normalizeLines(lines: CreateInvoiceDto['lines']): InvoiceLine[] {
    return lines.map((l) => ({ description: l.description.trim(), unit: l.unit?.trim() || null, quantity: l.quantity, unitPrice: l.unitPrice, vatRate: l.vatRate }));
  }

  private async draftFields(manager: EntityManager, organizationId: string, dto: CreateInvoiceDto) {
    const partner = await this.chartService.getPartner(organizationId, dto.partnerId, manager);
    const settings = await this.chartService.getSettings(organizationId, manager);
    const revenueAccount = dto.revenueAccount ?? settings.accountMapping.revenue;
    const chart = await this.chartService.chartIndex(organizationId, manager);
    if (!chart.isPostable(revenueAccount) || !revenueAccount.startsWith('5')) {
      throw invalid(ERROR_CODES.ACCOUNTING_ACCOUNT_INVALID, `Tài khoản doanh thu ${revenueAccount} không hợp lệ`);
    }
    const lines = this.normalizeLines(dto.lines);
    const totals = invoiceTotals(lines);
    return {
      invoiceDate: dto.invoiceDate,
      dueDate: dto.dueDate ?? null,
      partnerId: partner.id,
      buyerName: partner.name,
      buyerTaxCode: partner.taxCode,
      buyerAddress: partner.address,
      lines,
      revenueAccount,
      subtotal: totals.subtotal,
      vatAmount: totals.vatAmount,
      total: totals.total,
      note: dto.note?.trim() || null,
    };
  }

  async create(organizationId: string, dto: CreateInvoiceDto, userId: string | null, source: InvoiceSource = 'MANUAL', sourceRef: string | null = null, manager?: EntityManager): Promise<Invoice> {
    const run = async (m: EntityManager) => {
      if (sourceRef) {
        const existing = await m.findOne(Invoice, { where: { organizationId, source, sourceRef } });
        if (existing) return existing;
      }
      const settings = await this.chartService.getSettings(organizationId, m);
      const fields = await this.draftFields(m, organizationId, dto);
      return m.save(m.create(Invoice, { organizationId, series: settings.invoiceSeries, ...fields, status: 'DRAFT', source, sourceRef, createdBy: userId }));
    };
    return manager ? run(manager) : this.dataSource.transaction(run);
  }

  async update(organizationId: string, id: string, dto: UpdateInvoiceDto): Promise<InvoiceView> {
    await this.dataSource.transaction(async (manager) => {
      const invoice = await this.get(organizationId, id, manager);
      if (invoice.status !== 'DRAFT') throw this.notDraft();
      await manager.update(Invoice, { id }, await this.draftFields(manager, organizationId, dto));
    });
    return this.get(organizationId, id);
  }

  async remove(organizationId: string, id: string, actorId: string | null = null): Promise<void> {
    const invoice = await this.get(organizationId, id);
    if (invoice.status !== 'DRAFT') throw this.notDraft();
    // 10/12/2026: chup hoa don nhap vao thung rac roi moi xoa.
    await this.dataSource.transaction(async (manager) => {
      const row = await manager.findOne(Invoice, { where: { id, organizationId } });
      if (!row) return;
      await this.trashService?.record(manager, { organizationId, entityType: 'invoice', entityId: id, title: `${row.buyerName} - ${row.total}`, snapshot: { invoice: row }, deletedBy: actorId });
      await manager.delete(Invoice, { id, organizationId });
    });
  }

  /** Phat hanh: cap so, ghi so No 131 / Co doanh thu (thanh tien) va Co 33311 (thue GTGT). */
  async issue(organizationId: string, id: string, userId: string): Promise<InvoiceView> {
    await this.dataSource.transaction(async (manager) => {
      await lockLedger(manager, organizationId);
      const invoice = await this.get(organizationId, id, manager);
      if (invoice.status !== 'DRAFT') throw this.notDraft();
      const settings = await this.chartService.getSettings(organizationId, manager);
      const map = settings.accountMapping;
      const lines: EntryLineInput[] = [{ debitAccount: map.receivable, creditAccount: invoice.revenueAccount, amount: invoice.subtotal, description: 'Doanh thu' }];
      if (invoice.vatAmount > 0) lines.push({ debitAccount: map.receivable, creditAccount: map.vatOutput, amount: invoice.vatAmount, description: 'Thuế GTGT đầu ra' });
      const number = await nextSequence(manager, organizationId, `INV-${invoice.series}`, Number(invoice.invoiceDate.slice(0, 4)));
      const voucher = await this.vouchersService.createSystemVoucher(manager, organizationId, {
        type: 'SALES',
        date: invoice.invoiceDate,
        description: `Bán hàng theo hoá đơn ${formatInvoiceNumber(invoice.series, number)} - ${invoice.buyerName}`,
        partnerId: invoice.partnerId,
        source: 'INVOICE',
        sourceRef: invoice.id,
        lines: lines.filter((l) => l.amount > 0),
        createdBy: userId,
        post: true,
      });
      await manager.update(Invoice, { id }, { status: 'ISSUED', number, voucherId: voucher.id, issuedBy: userId, issuedAt: new Date() });
    });
    return this.get(organizationId, id);
  }

  async cancel(organizationId: string, id: string, reason: string, userId: string): Promise<InvoiceView> {
    await this.dataSource.transaction(async (manager) => {
      await lockLedger(manager, organizationId);
      const invoice = await this.get(organizationId, id, manager);
      if (invoice.status !== 'ISSUED') {
        throw new ConflictException({ message: 'Chỉ huỷ được hoá đơn đã phát hành', errorCode: ERROR_CODES.ACCOUNTING_INVOICE_NOT_ISSUED });
      }
      if (invoice.paidAmount > 0) {
        throw new ConflictException({ message: 'Hoá đơn đã có phiếu thu - huỷ phiếu thu trước', errorCode: ERROR_CODES.ACCOUNTING_INVOICE_NOT_ISSUED });
      }
      if (invoice.voucherId) await this.vouchersService.voidInTx(manager, organizationId, invoice.voucherId, `Huỷ hoá đơn: ${reason}`, userId, true);
      await manager.update(Invoice, { id }, { status: 'CANCELLED', cancelledBy: userId, cancelledAt: new Date(), cancelReason: reason.trim() });
    });
    return this.get(organizationId, id);
  }

  /** Cong no phai thu theo hoa don qua han (tuoi no) - hoa don da phat hanh con chua thu het. */
  async receivableAging(organizationId: string, asOf: string) {
    const invoices = await this.dataSource.getRepository(Invoice).find({ where: { organizationId, status: 'ISSUED' }, order: { invoiceDate: 'ASC' } });
    const paid = await this.paidAmounts(this.dataSource.manager, organizationId, invoices.map((i) => i.id));
    const buckets = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, over90: 0 };
    const rows = invoices
      .map((invoice) => {
        const outstanding = Math.max(0, invoice.total - (paid.get(invoice.id) ?? 0));
        const due = invoice.dueDate ?? invoice.invoiceDate;
        const daysOverdue = Math.floor((Date.parse(asOf) - Date.parse(due)) / 86_400_000);
        return { invoice, outstanding, daysOverdue };
      })
      .filter((r) => r.outstanding > 0 && r.invoice.invoiceDate <= asOf)
      .map((r) => {
        const bucket = r.daysOverdue <= 0 ? 'current' : r.daysOverdue <= 30 ? 'd1_30' : r.daysOverdue <= 60 ? 'd31_60' : r.daysOverdue <= 90 ? 'd61_90' : 'over90';
        buckets[bucket] += r.outstanding;
        return {
          invoiceId: r.invoice.id,
          displayNumber: formatInvoiceNumber(r.invoice.series, r.invoice.number),
          partnerId: r.invoice.partnerId,
          buyerName: r.invoice.buyerName,
          invoiceDate: r.invoice.invoiceDate,
          dueDate: r.invoice.dueDate,
          total: r.invoice.total,
          outstanding: r.outstanding,
          daysOverdue: Math.max(0, r.daysOverdue),
          bucket,
        };
      });
    return { asOf, buckets, rows };
  }

  private notDraft(): ConflictException {
    return new ConflictException({ message: 'Chỉ sửa, xoá hoặc phát hành được hoá đơn nháp', errorCode: ERROR_CODES.ACCOUNTING_INVOICE_NOT_DRAFT });
  }
}
