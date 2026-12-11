import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { ERROR_CODES } from '@app/common-dto';
import { BankAccount, BankStatementLine } from '../entities/bank.entity';
import { ChartService } from '../chart/chart.service';
import { VouchersService } from '../vouchers/vouchers.service';
import { invalid, notFound } from '../common/ledger-support';
import { parseStatementCsv } from './statement-parser';
import { MATCH_WINDOW_DAYS, VoucherMovement, autoMatches, candidatesFor } from './matching';
import { CreateBankAccountDto, CreateVoucherFromLineDto, ImportStatementDto, StatementQueryDto, UpdateBankAccountDto } from './dto/bank.dto';

const shiftDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * 10/12/2026: tai khoan ngan hang, nhap sao ke CSV va doi soat: tu dong khop khi chac chan, goi y ung vien khi co
 * nhieu, lap bao co/bao no tu dong sao ke chua co chung tu (nguon BANK).
 */
@Injectable()
export class BankService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly chartService: ChartService,
    private readonly vouchersService: VouchersService,
  ) {}

  listAccounts(organizationId: string): Promise<BankAccount[]> {
    return this.dataSource.getRepository(BankAccount).find({ where: { organizationId }, order: { name: 'ASC' } });
  }

  private async account(organizationId: string, id: string, manager: EntityManager = this.dataSource.manager): Promise<BankAccount> {
    const account = await manager.findOne(BankAccount, { where: { id, organizationId } });
    if (!account) throw notFound(ERROR_CODES.ACCOUNTING_BANK_ACCOUNT_NOT_FOUND, 'Không tìm thấy tài khoản ngân hàng');
    return account;
  }

  async createAccount(organizationId: string, dto: CreateBankAccountDto): Promise<BankAccount> {
    const chart = await this.chartService.chartIndex(organizationId);
    if (!chart.isPostable(dto.ledgerAccount)) throw invalid(ERROR_CODES.ACCOUNTING_ACCOUNT_INVALID, `Tài khoản ${dto.ledgerAccount} không hạch toán trực tiếp được`);
    const repo = this.dataSource.getRepository(BankAccount);
    if (await repo.exists({ where: { organizationId, accountNumber: dto.accountNumber } })) {
      throw new ConflictException({ message: 'Số tài khoản đã có', errorCode: ERROR_CODES.ACCOUNTING_ACCOUNT_CODE_TAKEN });
    }
    return repo.save(repo.create({ organizationId, ...dto, name: dto.name.trim(), bankName: dto.bankName.trim() }));
  }

  async updateAccount(organizationId: string, id: string, dto: UpdateBankAccountDto): Promise<BankAccount> {
    const account = await this.account(organizationId, id);
    if (dto.name !== undefined) account.name = dto.name.trim();
    if (dto.bankName !== undefined) account.bankName = dto.bankName.trim();
    if (dto.isActive !== undefined) account.isActive = dto.isActive;
    return this.dataSource.getRepository(BankAccount).save(account);
  }

  async importStatement(organizationId: string, dto: ImportStatementDto) {
    const account = await this.account(organizationId, dto.bankAccountId);
    const parsed = parseStatementCsv(dto.content);
    if ('error' in parsed) throw invalid(ERROR_CODES.ACCOUNTING_STATEMENT_INVALID, parsed.error, { detail: parsed.error });
    const importId = randomUUID();
    const result = await this.dataSource
      .createQueryBuilder()
      .insert()
      .into(BankStatementLine)
      .values(
        parsed.lines.map((l) => ({
          organizationId,
          bankAccountId: account.id,
          importId,
          lineDate: l.date,
          description: l.description,
          amount: l.amount,
          reference: l.reference,
          fingerprint: `${l.date}|${l.amount}|${l.reference ?? ''}|${l.description}`.slice(0, 300),
        })),
      )
      .orIgnore()
      .returning(['id'])
      .execute();
    const imported = result.raw.length;
    const matched = await this.autoMatch(organizationId, account.id);
    return { imported, skipped: parsed.lines.length - imported, autoMatched: matched };
  }

  /** Phat sinh tren tai khoan ngan hang theo tung chung tu (da ghi so) trong khoang ngay. */
  private async movements(manager: EntityManager, organizationId: string, ledgerAccount: string, from: string, to: string): Promise<VoucherMovement[]> {
    const rows: Array<{ voucher_id: string; number: string | null; date: string; description: string; net: string }> = await manager.query(
      `SELECT e.voucher_id, v.number, v.voucher_date::text AS date, v.description, SUM(e.debit - e.credit) AS net
       FROM ledger_entries e JOIN vouchers v ON v.id = e.voucher_id
       WHERE e.organization_id = $1 AND e.account_code = $2 AND e.kind = 'NORMAL' AND e.entry_date BETWEEN $3 AND $4
       GROUP BY e.voucher_id, v.number, v.voucher_date, v.description`,
      [organizationId, ledgerAccount, from, to],
    );
    return rows.map((r) => ({ voucherId: r.voucher_id, number: r.number, date: r.date, description: r.description, net: Number(r.net) }));
  }

  private async takenVoucherIds(manager: EntityManager, organizationId: string): Promise<Set<string>> {
    const rows: Array<{ voucher_id: string }> = await manager.query(
      `SELECT voucher_id FROM bank_statement_lines WHERE organization_id = $1 AND voucher_id IS NOT NULL`,
      [organizationId],
    );
    return new Set(rows.map((r) => r.voucher_id));
  }

  async autoMatch(organizationId: string, bankAccountId: string): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const account = await this.account(organizationId, bankAccountId, manager);
      const lines = await manager.find(BankStatementLine, { where: { organizationId, bankAccountId, status: 'UNMATCHED' } });
      if (lines.length === 0) return 0;
      const dates = lines.map((l) => l.lineDate).sort();
      const movements = await this.movements(manager, organizationId, account.ledgerAccount, shiftDays(dates[0], -MATCH_WINDOW_DAYS), shiftDays(dates[dates.length - 1], MATCH_WINDOW_DAYS));
      const pairs = autoMatches(lines.map((l) => ({ id: l.id, date: l.lineDate, amount: l.amount })), movements, await this.takenVoucherIds(manager, organizationId));
      for (const pair of pairs) await manager.update(BankStatementLine, { id: pair.lineId }, { status: 'MATCHED', voucherId: pair.voucherId });
      return pairs.length;
    });
  }

  /** Dong sao ke kem ung vien khop (cho dong chua khop). */
  async listLines(organizationId: string, query: StatementQueryDto) {
    const account = await this.account(organizationId, query.bankAccountId);
    const qb = this.dataSource
      .getRepository(BankStatementLine)
      .createQueryBuilder('l')
      .where('l.organization_id = :organizationId AND l.bank_account_id = :bankAccountId', { organizationId, bankAccountId: account.id });
    if (query.status) qb.andWhere('l.status = :status', { status: query.status });
    if (query.from) qb.andWhere('l.line_date >= :from', { from: query.from });
    if (query.to) qb.andWhere('l.line_date <= :to', { to: query.to });
    const lines = await qb.orderBy('l.line_date', 'DESC').addOrderBy('l.created_at', 'DESC').take(1000).getMany();
    const unmatched = lines.filter((l) => l.status === 'UNMATCHED');
    let movements: VoucherMovement[] = [];
    if (unmatched.length > 0) {
      const dates = unmatched.map((l) => l.lineDate).sort();
      movements = await this.movements(this.dataSource.manager, organizationId, account.ledgerAccount, shiftDays(dates[0], -MATCH_WINDOW_DAYS), shiftDays(dates[dates.length - 1], MATCH_WINDOW_DAYS));
    }
    const taken = await this.takenVoucherIds(this.dataSource.manager, organizationId);
    return lines.map((l) => ({
      ...l,
      candidates: l.status === 'UNMATCHED' ? candidatesFor({ id: l.id, date: l.lineDate, amount: l.amount }, movements, taken).slice(0, 5) : [],
    }));
  }

  private async line(manager: EntityManager, organizationId: string, id: string): Promise<BankStatementLine> {
    const line = await manager.findOne(BankStatementLine, { where: { id, organizationId } });
    if (!line) throw notFound(ERROR_CODES.ACCOUNTING_STATEMENT_LINE_NOT_FOUND, 'Không tìm thấy dòng sao kê');
    return line;
  }

  private assertUnmatched(line: BankStatementLine): void {
    if (line.status !== 'UNMATCHED') {
      throw new ConflictException({ message: 'Dòng sao kê đã được xử lý', errorCode: ERROR_CODES.ACCOUNTING_STATEMENT_LINE_MATCHED });
    }
  }

  async match(organizationId: string, id: string, voucherId: string) {
    await this.dataSource.transaction(async (manager) => {
      const line = await this.line(manager, organizationId, id);
      this.assertUnmatched(line);
      const account = await this.account(organizationId, line.bankAccountId, manager);
      const movements = await this.movements(manager, organizationId, account.ledgerAccount, shiftDays(line.lineDate, -MATCH_WINDOW_DAYS), shiftDays(line.lineDate, MATCH_WINDOW_DAYS));
      const ok = candidatesFor({ id, date: line.lineDate, amount: line.amount }, movements, await this.takenVoucherIds(manager, organizationId)).some((c) => c.voucherId === voucherId);
      if (!ok) throw invalid(ERROR_CODES.ACCOUNTING_STATEMENT_INVALID, 'Chứng từ không khớp chiều, số tiền hoặc ngày với dòng sao kê');
      await manager.update(BankStatementLine, { id }, { status: 'MATCHED', voucherId });
    });
    return this.line(this.dataSource.manager, organizationId, id);
  }

  async setStatus(organizationId: string, id: string, status: 'UNMATCHED' | 'IGNORED') {
    const line = await this.line(this.dataSource.manager, organizationId, id);
    if (status === 'IGNORED') this.assertUnmatched(line);
    await this.dataSource.getRepository(BankStatementLine).update({ id }, { status, voucherId: null });
    return this.line(this.dataSource.manager, organizationId, id);
  }

  /** Lap bao co (tien vao) / bao no (tien ra) tu dong sao ke va ghi so ngay, roi danh dau da khop. */
  async createVoucher(organizationId: string, id: string, dto: CreateVoucherFromLineDto, userId: string) {
    await this.dataSource.transaction(async (manager) => {
      const line = await this.line(manager, organizationId, id);
      this.assertUnmatched(line);
      const account = await this.account(organizationId, line.bankAccountId, manager);
      const incoming = line.amount > 0;
      const voucher = await this.vouchersService.createSystemVoucher(manager, organizationId, {
        type: incoming ? 'BANK_IN' : 'BANK_OUT',
        date: line.lineDate,
        description: dto.description?.trim() || line.description || (incoming ? 'Tiền vào tài khoản' : 'Tiền ra tài khoản'),
        partnerId: dto.partnerId ?? null,
        invoiceId: dto.invoiceId ?? null,
        source: 'BANK',
        sourceRef: line.id,
        lines: [
          incoming
            ? { debitAccount: account.ledgerAccount, creditAccount: dto.counterAccount, amount: line.amount }
            : { debitAccount: dto.counterAccount, creditAccount: account.ledgerAccount, amount: -line.amount },
        ],
        createdBy: userId,
        post: true,
      });
      await manager.update(BankStatementLine, { id }, { status: 'MATCHED', voucherId: voucher.id });
    });
    return this.line(this.dataSource.manager, organizationId, id);
  }

  /** Doi chieu: tong tien vao/ra theo sao ke va theo so ke toan cua tai khoan ngan hang trong ky. */
  async summary(organizationId: string, bankAccountId: string, from: string, to: string) {
    const account = await this.account(organizationId, bankAccountId);
    const [statement]: Array<{ inflow: string | null; outflow: string | null; unmatched: string }> = await this.dataSource.query(
      `SELECT SUM(amount) FILTER (WHERE amount > 0) AS inflow, -SUM(amount) FILTER (WHERE amount < 0) AS outflow,
              COUNT(*) FILTER (WHERE status = 'UNMATCHED') AS unmatched
       FROM bank_statement_lines WHERE organization_id = $1 AND bank_account_id = $2 AND line_date BETWEEN $3 AND $4`,
      [organizationId, account.id, from, to],
    );
    const [books]: Array<{ debit: string | null; credit: string | null }> = await this.dataSource.query(
      `SELECT SUM(debit) AS debit, SUM(credit) AS credit FROM ledger_entries
       WHERE organization_id = $1 AND account_code = $2 AND kind = 'NORMAL' AND entry_date BETWEEN $3 AND $4`,
      [organizationId, account.ledgerAccount, from, to],
    );
    const statementIn = Number(statement?.inflow ?? 0);
    const statementOut = Number(statement?.outflow ?? 0);
    const booksIn = Number(books?.debit ?? 0);
    const booksOut = Number(books?.credit ?? 0);
    return {
      bankAccountId: account.id,
      from,
      to,
      statementIn,
      statementOut,
      booksIn,
      booksOut,
      difference: Math.round((statementIn - statementOut - (booksIn - booksOut)) * 100) / 100,
      unmatched: Number(statement?.unmatched ?? 0),
    };
  }
}
