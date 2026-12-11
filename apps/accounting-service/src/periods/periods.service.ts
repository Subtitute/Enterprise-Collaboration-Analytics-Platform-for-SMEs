import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { ERROR_CODES } from '@app/common-dto';
import { FiscalPeriod } from '../entities/fiscal-period.entity';
import { LedgerEntry } from '../entities/ledger-entry.entity';
import { Partner } from '../entities/partner.entity';
import { AccountingSettings } from '../entities/accounting-settings.entity';
import { ChartService } from '../chart/chart.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { closingEntries, openingError, roundMoney } from '../ledger/ledger-rules';
import { PROFIT_CURRENT_YEAR } from '../ledger/chart-catalog';
import { invalid, lockLedger } from '../common/ledger-support';
import { OpeningBalancesDto } from './dto/periods.dto';

export interface PeriodView {
  month: string;
  status: 'OPEN' | 'CLOSED';
  closedAt: Date | null;
  closingVoucherId: string | null;
  posted: number;
  drafts: number;
}

/** Ngay cuoi thang (YYYY-MM -> YYYY-MM-DD). */
export function lastDayOf(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/**
 * 10/12/2026: ky ke toan thang - khoa so kem ket chuyen (5xx-8xx ve 911, ket qua ve 4212, thang 1 chuyen 4212 nam
 * truoc sang 4211), mo lai ky (huy but toan ket chuyen), so du dau ky.
 */
@Injectable()
export class PeriodsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly chartService: ChartService,
    private readonly vouchersService: VouchersService,
  ) {}

  /** Cac thang co chung tu hoac da tung khoa so, moi nhat truoc. */
  async list(organizationId: string): Promise<PeriodView[]> {
    const counts: Array<{ month: string; posted: string; drafts: string }> = await this.dataSource.query(
      `SELECT to_char(voucher_date, 'YYYY-MM') AS month,
              COUNT(*) FILTER (WHERE status = 'POSTED' AND type <> 'CLOSING') AS posted,
              COUNT(*) FILTER (WHERE status = 'DRAFT') AS drafts
       FROM vouchers WHERE organization_id = $1 GROUP BY 1`,
      [organizationId],
    );
    const periods = await this.dataSource.getRepository(FiscalPeriod).find({ where: { organizationId } });
    const months = new Set([...counts.map((c) => c.month), ...periods.map((p) => p.month)]);
    return [...months]
      .sort((x, y) => y.localeCompare(x))
      .map((month) => {
        const period = periods.find((p) => p.month === month);
        const count = counts.find((c) => c.month === month);
        return {
          month,
          status: period?.status ?? 'OPEN',
          closedAt: period?.status === 'CLOSED' ? period.closedAt : null,
          closingVoucherId: period?.status === 'CLOSED' ? period.closingVoucherId : null,
          posted: Number(count?.posted ?? 0),
          drafts: Number(count?.drafts ?? 0),
        };
      });
  }

  async close(organizationId: string, month: string, userId: string): Promise<PeriodView[]> {
    await this.dataSource.transaction(async (manager) => {
      await lockLedger(manager, organizationId);
      const start = `${month}-01`;
      const end = lastDayOf(month);
      const existing = await manager.findOne(FiscalPeriod, { where: { organizationId, month } });
      if (existing?.status === 'CLOSED') throw this.orderError(`Kỳ ${month} đã khoá sổ`, month);
      // Khoa so lan luot: moi thang truoc do co chung tu da ghi so phai khoa truoc.
      const [earlier]: Array<{ month: string }> = await manager.query(
        `SELECT to_char(v.voucher_date, 'YYYY-MM') AS month FROM vouchers v
         WHERE v.organization_id = $1 AND v.status = 'POSTED' AND v.voucher_date < $2
           AND NOT EXISTS (SELECT 1 FROM fiscal_periods p WHERE p.organization_id = v.organization_id
                           AND p.month = to_char(v.voucher_date, 'YYYY-MM') AND p.status = 'CLOSED')
         ORDER BY v.voucher_date LIMIT 1`,
        [organizationId, start],
      );
      if (earlier) throw this.orderError(`Cần khoá sổ kỳ ${earlier.month} trước`, earlier.month);
      const [drafts]: Array<{ n: string }> = await manager.query(
        `SELECT COUNT(*) AS n FROM vouchers WHERE organization_id = $1 AND status = 'DRAFT' AND voucher_date BETWEEN $2 AND $3`,
        [organizationId, start, end],
      );
      if (Number(drafts.n) > 0) {
        throw new ConflictException({
          message: `Kỳ ${month} còn ${drafts.n} chứng từ nháp - ghi sổ hoặc xoá trước khi khoá sổ`,
          errorCode: ERROR_CODES.ACCOUNTING_PERIOD_HAS_DRAFTS,
          errorParams: { month, count: Number(drafts.n) },
        });
      }
      const movements: Array<{ account_code: string; debit: string; credit: string }> = await manager.query(
        `SELECT account_code, SUM(debit) AS debit, SUM(credit) AS credit FROM ledger_entries
         WHERE organization_id = $1 AND kind = 'NORMAL' AND entry_date BETWEEN $2 AND $3 GROUP BY account_code`,
        [organizationId, start, end],
      );
      let priorYearProfit = 0;
      if (month.endsWith('-01')) {
        const [row]: Array<{ profit: string | null }> = await manager.query(
          `SELECT SUM(credit - debit) AS profit FROM ledger_entries WHERE organization_id = $1 AND account_code = $2 AND entry_date < $3`,
          [organizationId, PROFIT_CURRENT_YEAR, start],
        );
        priorYearProfit = roundMoney(Number(row?.profit ?? 0));
      }
      const lines = closingEntries(
        movements.map((m) => ({ accountCode: m.account_code, debit: Number(m.debit), credit: Number(m.credit) })),
        priorYearProfit,
      );
      let closingVoucherId: string | null = null;
      if (lines.length > 0) {
        const voucher = await this.vouchersService.createSystemVoucher(manager, organizationId, {
          type: 'CLOSING',
          date: end,
          description: `Kết chuyển cuối kỳ ${month}`,
          source: 'CLOSING',
          lines,
          createdBy: userId,
          post: true,
        });
        closingVoucherId = voucher.id;
      }
      await manager.save(FiscalPeriod, { organizationId, month, status: 'CLOSED', closingVoucherId, closedBy: userId, closedAt: new Date() });
    });
    return this.list(organizationId);
  }

  async reopen(organizationId: string, month: string, userId: string): Promise<PeriodView[]> {
    await this.dataSource.transaction(async (manager) => {
      await lockLedger(manager, organizationId);
      const period = await manager.findOne(FiscalPeriod, { where: { organizationId, month } });
      if (period?.status !== 'CLOSED') throw this.orderError(`Kỳ ${month} chưa khoá sổ`, month);
      const [later]: Array<{ month: string }> = await manager.query(
        `SELECT month FROM fiscal_periods WHERE organization_id = $1 AND status = 'CLOSED' AND month > $2 ORDER BY month DESC LIMIT 1`,
        [organizationId, month],
      );
      if (later) throw this.orderError(`Cần mở lại kỳ ${later.month} trước`, later.month);
      const closingVoucherId = period.closingVoucherId;
      await manager.update(FiscalPeriod, { organizationId, month }, { status: 'OPEN', closingVoucherId: null });
      if (closingVoucherId) await this.vouchersService.voidInTx(manager, organizationId, closingVoucherId, `Mở lại kỳ ${month}`, userId, true);
    });
    return this.list(organizationId);
  }

  async getOpening(organizationId: string): Promise<{ date: string | null; lines: Array<{ accountCode: string; partnerId: string | null; debit: number; credit: number }> }> {
    const settings = await this.chartService.getSettings(organizationId);
    const rows = await this.dataSource.getRepository(LedgerEntry).find({ where: { organizationId, kind: 'OPENING' }, order: { accountCode: 'ASC' } });
    return {
      date: settings.openingDate,
      lines: rows.map((r) => ({ accountCode: r.accountCode, partnerId: r.partnerId, debit: r.debit, credit: r.credit })),
    };
  }

  /** Thay toan bo so du dau ky. Chi lam duoc khi chua khoa so ky nao. */
  async setOpening(organizationId: string, dto: OpeningBalancesDto) {
    await this.dataSource.transaction(async (manager) => {
      await lockLedger(manager, organizationId);
      if (await manager.exists(FiscalPeriod, { where: { organizationId, status: 'CLOSED' } })) {
        throw new ConflictException({ message: 'Đã có kỳ khoá sổ - mở lại các kỳ trước khi sửa số dư đầu', errorCode: ERROR_CODES.ACCOUNTING_PERIOD_CLOSED });
      }
      const chart = await this.chartService.chartIndex(organizationId, manager);
      const lines = dto.lines.map((l) => ({ accountCode: l.accountCode, partnerId: l.partnerId ?? null, debit: roundMoney(l.debit ?? 0), credit: roundMoney(l.credit ?? 0) }));
      const error = openingError(lines, chart);
      if (error) throw invalid(ERROR_CODES.ACCOUNTING_OPENING_UNBALANCED, error, { detail: error });
      const partnerIds = [...new Set(lines.map((l) => l.partnerId).filter((x): x is string => !!x))];
      if (partnerIds.length > 0 && (await manager.count(Partner, { where: { organizationId, id: In(partnerIds) } })) !== partnerIds.length) {
        throw invalid(ERROR_CODES.ACCOUNTING_PARTNER_NOT_FOUND, 'Đối tượng công nợ không thuộc doanh nghiệp');
      }
      await manager.delete(LedgerEntry, { organizationId, kind: 'OPENING' });
      const nonZero = lines.filter((l) => l.debit > 0 || l.credit > 0);
      if (nonZero.length > 0) {
        await manager.insert(LedgerEntry, nonZero.map((l) => ({ ...l, organizationId, voucherId: null, entryDate: dto.date, kind: 'OPENING' as const })));
      }
      await manager.update(AccountingSettings, { organizationId }, { openingDate: dto.date });
    });
    return this.getOpening(organizationId);
  }

  private orderError(message: string, month: string): ConflictException {
    return new ConflictException({ message, errorCode: ERROR_CODES.ACCOUNTING_PERIOD_ORDER, errorParams: { month } });
  }
}
