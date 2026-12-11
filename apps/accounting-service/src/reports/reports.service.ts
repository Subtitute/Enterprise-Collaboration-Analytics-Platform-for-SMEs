import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { PaginatedResponse, paginate } from '@app/common-dto';
import { Partner } from '../entities/partner.entity';
import { ChartService } from '../chart/chart.service';
import { BalanceFact, roundMoney, trialBalance } from '../ledger/ledger-rules';
import { BALANCE_SHEET, INCOME_STATEMENT, ReportResult, evaluateReport } from '../ledger/report-templates';

export interface JournalRow {
  voucherId: string;
  date: string;
  number: string;
  type: string;
  description: string;
  lineDescription: string | null;
  debitAccount: string;
  creditAccount: string;
  amount: number;
}

export interface LedgerRowView {
  voucherId: string;
  date: string;
  number: string;
  description: string;
  counterAccount: string;
  partnerId: string | null;
  debit: number;
  credit: number;
  balance: number;
}

const dayBefore = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * 10/12/2026: so sach va bao cao ke toan, tong hop truc tiep tu bang ledger_entries (so cai) va voucher_lines.
 * So du dau ky = moi dong truoc ngay bat dau + so du dau (OPENING).
 */
@Injectable()
export class ReportsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly chartService: ChartService,
  ) {}

  /** Tong hop theo (tai khoan, doi tuong): so du truoc `from` va phat sinh trong [from, to]. */
  async facts(organizationId: string, from: string, to: string, excludeClosing = false, accountPrefix?: string): Promise<BalanceFact[]> {
    const params: unknown[] = [organizationId, from, to];
    let filter = '';
    if (accountPrefix) {
      params.push(`${accountPrefix}%`);
      filter = 'AND account_code LIKE $4';
    }
    const movementKinds = excludeClosing ? `('NORMAL')` : `('NORMAL', 'CLOSING')`;
    const rows: Array<{ account_code: string; partner_id: string | null; opening: string; debit: string; credit: string }> = await this.dataSource.query(
      `SELECT account_code, partner_id,
              SUM(CASE WHEN kind = 'OPENING' OR entry_date < $2 THEN debit - credit ELSE 0 END) AS opening,
              SUM(CASE WHEN kind IN ${movementKinds} AND entry_date >= $2 THEN debit ELSE 0 END) AS debit,
              SUM(CASE WHEN kind IN ${movementKinds} AND entry_date >= $2 THEN credit ELSE 0 END) AS credit
       FROM ledger_entries
       WHERE organization_id = $1 AND entry_date <= $3 ${filter}
       GROUP BY account_code, partner_id`,
      params,
    );
    return rows.map((r) => ({ accountCode: r.account_code, partnerId: r.partner_id, openingNet: Number(r.opening), debit: Number(r.debit), credit: Number(r.credit) }));
  }

  async journal(organizationId: string, from: string, to: string, page: number, limit: number): Promise<PaginatedResponse<JournalRow>> {
    const where = `v.organization_id = $1 AND v.status = 'POSTED' AND v.voucher_date BETWEEN $2 AND $3`;
    const [{ total }]: Array<{ total: string }> = await this.dataSource.query(
      `SELECT COUNT(*) AS total FROM voucher_lines l JOIN vouchers v ON v.id = l.voucher_id WHERE ${where}`,
      [organizationId, from, to],
    );
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT v.id AS voucher_id, v.voucher_date::text AS date, v.number, v.type, v.description, l.description AS line_description,
              l.debit_account, l.credit_account, l.amount
       FROM voucher_lines l JOIN vouchers v ON v.id = l.voucher_id WHERE ${where}
       ORDER BY v.voucher_date, v.number, l.line_no LIMIT $4 OFFSET $5`,
      [organizationId, from, to, limit, (page - 1) * limit],
    );
    const data = rows.map((r) => ({
      voucherId: r.voucher_id as string,
      date: r.date as string,
      number: r.number as string,
      type: r.type as string,
      description: r.description as string,
      lineDescription: r.line_description as string | null,
      debitAccount: r.debit_account as string,
      creditAccount: r.credit_account as string,
      amount: Number(r.amount),
    }));
    return paginate(data, Number(total), page, limit);
  }

  /** So cai/so chi tiet 1 tai khoan (gom tai khoan con), loc theo doi tuong neu co - kem tai khoan doi ung. */
  async ledger(organizationId: string, account: string, from: string, to: string, partnerId?: string) {
    const params: unknown[] = [organizationId, `${account}%`, from, to];
    const partnerFilter = partnerId ? `AND partner_id = $5` : '';
    if (partnerId) params.push(partnerId);
    const [opening]: Array<{ net: string | null }> = await this.dataSource.query(
      `SELECT SUM(debit - credit) AS net FROM ledger_entries
       WHERE organization_id = $1 AND account_code LIKE $2 AND (kind = 'OPENING' OR entry_date < $3) AND entry_date <= $4 ${partnerFilter}`,
      params,
    );
    const lineParams: unknown[] = [organizationId, `${account}%`, from, to];
    const sidePartner = (side: 'debit' | 'credit') => (partnerId ? `AND l.${side}_partner_id = $5` : '');
    if (partnerId) lineParams.push(partnerId);
    const lines: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT * FROM (
         SELECT v.id AS voucher_id, v.voucher_date::text AS date, v.number, COALESCE(l.description, v.description) AS description,
                l.credit_account AS counter_account, l.debit_partner_id AS partner_id, l.amount AS debit, 0 AS credit, l.line_no
         FROM voucher_lines l JOIN vouchers v ON v.id = l.voucher_id
         WHERE v.organization_id = $1 AND v.status = 'POSTED' AND v.voucher_date BETWEEN $3 AND $4
           AND l.debit_account LIKE $2 AND l.credit_account NOT LIKE $2 ${sidePartner('debit')}
         UNION ALL
         SELECT v.id, v.voucher_date::text, v.number, COALESCE(l.description, v.description),
                l.debit_account, l.credit_partner_id, 0, l.amount, l.line_no
         FROM voucher_lines l JOIN vouchers v ON v.id = l.voucher_id
         WHERE v.organization_id = $1 AND v.status = 'POSTED' AND v.voucher_date BETWEEN $3 AND $4
           AND l.credit_account LIKE $2 AND l.debit_account NOT LIKE $2 ${sidePartner('credit')}
       ) x ORDER BY date, number, line_no`,
      lineParams,
    );
    let balance = roundMoney(Number(opening?.net ?? 0));
    const openingBalance = balance;
    let totalDebit = 0;
    let totalCredit = 0;
    const rows: LedgerRowView[] = lines.map((r) => {
      const debit = Number(r.debit);
      const credit = Number(r.credit);
      totalDebit += debit;
      totalCredit += credit;
      balance = roundMoney(balance + debit - credit);
      return {
        voucherId: r.voucher_id as string,
        date: r.date as string,
        number: r.number as string,
        description: r.description as string,
        counterAccount: r.counter_account as string,
        partnerId: r.partner_id as string | null,
        debit,
        credit,
        balance,
      };
    });
    return { account, partnerId: partnerId ?? null, from, to, openingBalance, rows, totalDebit: roundMoney(totalDebit), totalCredit: roundMoney(totalCredit), closingBalance: balance };
  }

  async trialBalance(organizationId: string, from: string, to: string) {
    const chart = await this.chartService.chartIndex(organizationId);
    return { from, to, ...trialBalance(await this.facts(organizationId, from, to), chart) };
  }

  /** Cong no theo doi tuong cua 1 tai khoan theo doi cong no (131, 331, 141, 334...). */
  async partnerBalances(organizationId: string, account: string, from: string, to: string) {
    const facts = await this.facts(organizationId, from, to, false, account);
    const byPartner = new Map<string, { opening: number; debit: number; credit: number }>();
    for (const f of facts) {
      const key = f.partnerId ?? '';
      const row = byPartner.get(key) ?? { opening: 0, debit: 0, credit: 0 };
      row.opening += f.openingNet;
      row.debit += f.debit;
      row.credit += f.credit;
      byPartner.set(key, row);
    }
    const ids = [...byPartner.keys()].filter(Boolean);
    const partners = ids.length ? await this.dataSource.getRepository(Partner).find({ where: { organizationId, id: In(ids) } }) : [];
    const rows = [...byPartner.entries()]
      .map(([partnerId, r]) => {
        const closing = roundMoney(r.opening + r.debit - r.credit);
        const opening = roundMoney(r.opening);
        const partner = partners.find((p) => p.id === partnerId);
        return {
          partnerId: partnerId || null,
          partnerCode: partner?.code ?? null,
          partnerName: partner?.name ?? null,
          openingDebit: Math.max(opening, 0),
          openingCredit: Math.max(-opening, 0),
          debit: roundMoney(r.debit),
          credit: roundMoney(r.credit),
          closingDebit: Math.max(closing, 0),
          closingCredit: Math.max(-closing, 0),
        };
      })
      .filter((r) => r.openingDebit || r.openingCredit || r.debit || r.credit)
      .sort((x, y) => (x.partnerCode ?? '').localeCompare(y.partnerCode ?? ''));
    return { account, from, to, rows };
  }

  /** B01a-DNN tai ngay `date`, kem cot so dau nam de so sanh. */
  async balanceSheet(organizationId: string, date: string) {
    const yearStart = `${date.slice(0, 4)}-01-01`;
    const current = evaluateReport(BALANCE_SHEET, await this.facts(organizationId, date, date));
    const beginning = evaluateReport(BALANCE_SHEET, await this.facts(organizationId, yearStart, dayBefore(yearStart)));
    return this.withComparative(current, beginning, { date });
  }

  /** B02-DNN cho [from, to] (khong tinh but toan ket chuyen), kem cung ky nam truoc. */
  async incomeStatement(organizationId: string, from: string, to: string) {
    const shift = (d: string) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`.replace(/-02-29$/, '-02-28');
    const current = evaluateReport(INCOME_STATEMENT, await this.facts(organizationId, from, to, true));
    const previous = evaluateReport(INCOME_STATEMENT, await this.facts(organizationId, shift(from), shift(to), true));
    return this.withComparative(current, previous, { from, to });
  }

  private withComparative(current: ReportResult, previous: ReportResult, extra: Record<string, string>) {
    return {
      ...current,
      ...extra,
      lines: current.lines.map((line, i) => ({ ...line, previousAmount: previous.lines[i].amount })),
    };
  }
}
