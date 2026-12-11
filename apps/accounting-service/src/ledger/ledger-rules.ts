import {
  BalanceSide,
  CLOSING_EXPENSE_PREFIXES,
  CLOSING_REVENUE_PREFIXES,
  PROFIT_CURRENT_YEAR,
  PROFIT_PRIOR_YEARS,
  RESULT_ACCOUNT,
} from './chart-catalog';

// 10/12/2026: quy tac so cai dang ham thuan (khong DB) de kiem thu doc lap. Chung tu ghi theo kieu "dinh khoan"
// quen thuoc o Viet Nam: moi dong = 1 TK No + 1 TK Co + so tien, nen tong No luon bang tong Co.

export type VoucherType = 'RECEIPT' | 'PAYMENT' | 'BANK_IN' | 'BANK_OUT' | 'SALES' | 'PURCHASE' | 'GENERAL' | 'CLOSING';

/** Tien to so chung tu theo loai (PT0001 = phieu thu...). */
export const VOUCHER_PREFIX: Record<VoucherType, string> = {
  RECEIPT: 'PT',
  PAYMENT: 'PC',
  BANK_IN: 'BC',
  BANK_OUT: 'BN',
  SALES: 'BH',
  PURCHASE: 'MH',
  GENERAL: 'NVK',
  CLOSING: 'KC',
};

export interface ChartAccount {
  code: string;
  name: string;
  balanceSide: BalanceSide;
  tracksPartner: boolean;
  isActive: boolean;
}

/** Chi muc danh muc tai khoan: tai khoan co tai khoan con dang dung thi khong hach toan truc tiep. */
export class ChartIndex {
  private readonly byCode = new Map<string, ChartAccount>();
  private readonly parents = new Set<string>();

  constructor(accounts: ChartAccount[]) {
    for (const account of accounts) this.byCode.set(account.code, account);
    for (const account of accounts) {
      if (!account.isActive) continue;
      for (const other of accounts) {
        if (other.code !== account.code && account.code.startsWith(other.code)) this.parents.add(other.code);
      }
    }
  }

  get(code: string): ChartAccount | undefined {
    return this.byCode.get(code);
  }

  isPostable(code: string): boolean {
    const account = this.byCode.get(code);
    return !!account && account.isActive && !this.parents.has(code);
  }

  all(): ChartAccount[] {
    return [...this.byCode.values()].sort((x, y) => x.code.localeCompare(y.code));
  }
}

export interface EntryLineInput {
  debitAccount: string;
  creditAccount: string;
  amount: number;
  debitPartnerId?: string | null;
  creditPartnerId?: string | null;
  description?: string | null;
}

export interface NormalizedLine {
  lineNo: number;
  debitAccount: string;
  creditAccount: string;
  amount: number;
  debitPartnerId: string | null;
  creditPartnerId: string | null;
  description: string | null;
}

export const MAX_AMOUNT = 1e15;

export function roundMoney(value: number): number {
  const rounded = Math.round(Math.abs(value) * 100) / 100;
  return value < 0 ? -rounded : rounded;
}

/**
 * Chuan hoa + kiem tra cac dong dinh khoan. Tra ve thong bao loi (tieng Viet) hoac danh sach dong da chuan hoa.
 * Doi tuong cong no cua dong mac dinh lay theo doi tuong cua chung tu, chi gan vao ben co tai khoan theo doi cong no.
 */
export function normalizeLines(
  type: VoucherType,
  lines: EntryLineInput[],
  chart: ChartIndex,
  defaultPartnerId: string | null,
): { error: string } | { lines: NormalizedLine[] } {
  if (lines.length === 0) return { error: 'Chứng từ phải có ít nhất một dòng định khoản' };
  const result: NormalizedLine[] = [];
  for (const [index, line] of lines.entries()) {
    const no = index + 1;
    const amount = roundMoney(Number(line.amount));
    if (!Number.isFinite(amount) || amount <= 0 || amount >= MAX_AMOUNT) return { error: `Dòng ${no}: số tiền phải lớn hơn 0` };
    if (line.debitAccount === line.creditAccount) return { error: `Dòng ${no}: tài khoản Nợ và Có phải khác nhau` };
    for (const [side, code] of [['Nợ', line.debitAccount], ['Có', line.creditAccount]] as const) {
      if (!chart.get(code)) return { error: `Dòng ${no}: không có tài khoản ${side} ${code}` };
      if (!chart.isPostable(code)) return { error: `Dòng ${no}: tài khoản ${code} là tài khoản tổng hợp hoặc đã ngừng dùng, hãy chọn tài khoản chi tiết` };
    }
    const debitPartnerId = chart.get(line.debitAccount)!.tracksPartner ? (line.debitPartnerId ?? defaultPartnerId) : null;
    const creditPartnerId = chart.get(line.creditAccount)!.tracksPartner ? (line.creditPartnerId ?? defaultPartnerId) : null;
    if (chart.get(line.debitAccount)!.tracksPartner && !debitPartnerId) return { error: `Dòng ${no}: tài khoản ${line.debitAccount} cần chọn đối tượng công nợ` };
    if (chart.get(line.creditAccount)!.tracksPartner && !creditPartnerId) return { error: `Dòng ${no}: tài khoản ${line.creditAccount} cần chọn đối tượng công nợ` };
    const typeError = typeRuleError(type, line.debitAccount, line.creditAccount);
    if (typeError) return { error: `Dòng ${no}: ${typeError}` };
    result.push({
      lineNo: no,
      debitAccount: line.debitAccount,
      creditAccount: line.creditAccount,
      amount,
      debitPartnerId,
      creditPartnerId,
      description: line.description?.trim() || null,
    });
  }
  return { lines: result };
}

function typeRuleError(type: VoucherType, debit: string, credit: string): string | null {
  switch (type) {
    case 'RECEIPT':
      return debit.startsWith('111') ? null : 'phiếu thu phải ghi Nợ tài khoản tiền mặt (111)';
    case 'PAYMENT':
      return credit.startsWith('111') ? null : 'phiếu chi phải ghi Có tài khoản tiền mặt (111)';
    case 'BANK_IN':
      return debit.startsWith('112') ? null : 'báo có phải ghi Nợ tài khoản tiền gửi (112)';
    case 'BANK_OUT':
      return credit.startsWith('112') ? null : 'báo nợ phải ghi Có tài khoản tiền gửi (112)';
    default:
      return null;
  }
}

export type LedgerKind = 'NORMAL' | 'CLOSING' | 'OPENING';

export interface LedgerRow {
  accountCode: string;
  partnerId: string | null;
  debit: number;
  credit: number;
}

/** Moi dong dinh khoan sinh 2 dong so cai: ben No va ben Co. */
export function ledgerRows(lines: NormalizedLine[]): LedgerRow[] {
  return lines.flatMap((line) => [
    { accountCode: line.debitAccount, partnerId: line.debitPartnerId, debit: line.amount, credit: 0 },
    { accountCode: line.creditAccount, partnerId: line.creditPartnerId, debit: 0, credit: line.amount },
  ]);
}

/** So du dau (OPENING): tong No phai bang tong Co. */
export function openingError(rows: Array<{ accountCode: string; partnerId?: string | null; debit: number; credit: number }>, chart: ChartIndex): string | null {
  let debit = 0;
  let credit = 0;
  for (const [index, row] of rows.entries()) {
    const no = index + 1;
    if (!chart.isPostable(row.accountCode)) return `Dòng ${no}: tài khoản ${row.accountCode} không hạch toán trực tiếp được`;
    if (chart.get(row.accountCode)!.tracksPartner && !row.partnerId) return `Dòng ${no}: tài khoản ${row.accountCode} cần chọn đối tượng công nợ`;
    if (row.debit < 0 || row.credit < 0 || (row.debit > 0 && row.credit > 0)) return `Dòng ${no}: chỉ nhập một bên Nợ hoặc Có, không âm`;
    debit += roundMoney(row.debit);
    credit += roundMoney(row.credit);
  }
  if (roundMoney(debit - credit) !== 0) return `Tổng dư Nợ (${debit}) phải bằng tổng dư Có (${credit})`;
  return null;
}

export interface AccountMovement {
  accountCode: string;
  debit: number;
  credit: number;
}

/**
 * But toan ket chuyen cua 1 ky: doanh thu/thu nhap (so du Co) va chi phi (so du No) ve 911, ket qua ve 4212.
 * `priorYearProfit` (chi truyen o thang 1): so du 4212 cuoi nam truoc (duong = lai) chuyen sang 4211.
 */
export function closingEntries(movements: AccountMovement[], priorYearProfit = 0): EntryLineInput[] {
  const lines: EntryLineInput[] = [];
  let result = 0;
  for (const m of [...movements].sort((x, y) => x.accountCode.localeCompare(y.accountCode))) {
    const net = roundMoney(m.debit - m.credit);
    if (net === 0) continue;
    const isRevenue = CLOSING_REVENUE_PREFIXES.some((p) => m.accountCode.startsWith(p));
    const isExpense = CLOSING_EXPENSE_PREFIXES.some((p) => m.accountCode.startsWith(p));
    if (!isRevenue && !isExpense) continue;
    // So du Co (net < 0) ghi No TK do / Co 911; so du No ghi No 911 / Co TK do.
    if (net < 0) lines.push({ debitAccount: m.accountCode, creditAccount: RESULT_ACCOUNT, amount: -net, description: 'Kết chuyển sang 911' });
    else lines.push({ debitAccount: RESULT_ACCOUNT, creditAccount: m.accountCode, amount: net, description: 'Kết chuyển sang 911' });
    result -= net;
  }
  result = roundMoney(result);
  if (result > 0) lines.push({ debitAccount: RESULT_ACCOUNT, creditAccount: PROFIT_CURRENT_YEAR, amount: result, description: 'Kết chuyển lãi' });
  if (result < 0) lines.push({ debitAccount: PROFIT_CURRENT_YEAR, creditAccount: RESULT_ACCOUNT, amount: -result, description: 'Kết chuyển lỗ' });
  const prior = roundMoney(priorYearProfit);
  if (prior > 0) lines.push({ debitAccount: PROFIT_CURRENT_YEAR, creditAccount: PROFIT_PRIOR_YEARS, amount: prior, description: 'Chuyển lợi nhuận năm trước' });
  if (prior < 0) lines.push({ debitAccount: PROFIT_PRIOR_YEARS, creditAccount: PROFIT_CURRENT_YEAR, amount: -prior, description: 'Chuyển lỗ năm trước' });
  return lines;
}

/** Tong hop so du theo (tai khoan chi tiet, doi tuong): net = No - Co. */
export interface BalanceFact {
  accountCode: string;
  partnerId: string | null;
  openingNet: number;
  debit: number;
  credit: number;
}

export interface TrialBalanceRow {
  code: string;
  name: string;
  level: number;
  openingDebit: number;
  openingCredit: number;
  debit: number;
  credit: number;
  closingDebit: number;
  closingCredit: number;
}

function split(net: number): [number, number] {
  const value = roundMoney(net);
  return value >= 0 ? [value, 0] : [0, -value];
}

/**
 * Bang can doi tai khoan (mau F01-DNN): so du dau, phat sinh, so du cuoi cua moi tai khoan, cong don len tai khoan
 * cap tren. Tai khoan luong tinh/theo doi cong no tach du No va du Co theo tung doi tuong (khong bu tru).
 */
export function trialBalance(facts: BalanceFact[], chart: ChartIndex): { rows: TrialBalanceRow[]; totals: Omit<TrialBalanceRow, 'code' | 'name' | 'level'> } {
  const leaf = new Map<string, Omit<TrialBalanceRow, 'code' | 'name' | 'level'>>();
  const zero = () => ({ openingDebit: 0, openingCredit: 0, debit: 0, credit: 0, closingDebit: 0, closingCredit: 0 });
  for (const fact of facts) {
    const row = leaf.get(fact.accountCode) ?? zero();
    const [od, oc] = split(fact.openingNet);
    const [cd, cc] = split(fact.openingNet + fact.debit - fact.credit);
    row.openingDebit += od;
    row.openingCredit += oc;
    row.debit += fact.debit;
    row.credit += fact.credit;
    row.closingDebit += cd;
    row.closingCredit += cc;
    leaf.set(fact.accountCode, row);
  }
  // Tai khoan khong theo doi doi tuong: bu tru trong chinh tai khoan (1 so du).
  for (const [code, row] of leaf) {
    const account = chart.get(code);
    if (account && !account.tracksPartner && account.balanceSide !== 'BOTH') {
      [row.openingDebit, row.openingCredit] = split(row.openingDebit - row.openingCredit);
      [row.closingDebit, row.closingCredit] = split(row.closingDebit - row.closingCredit);
    }
  }
  const accounts = chart.all();
  const rows: TrialBalanceRow[] = [];
  for (const account of accounts) {
    const sum = zero();
    let has = false;
    for (const [code, row] of leaf) {
      if (code !== account.code && !code.startsWith(account.code)) continue;
      // Chi cong tai khoan la (chi tiet nhat), tranh cong 2 lan khi so lieu cu nam o tai khoan cap tren.
      has = true;
      for (const key of Object.keys(sum) as Array<keyof typeof sum>) sum[key] += row[key];
    }
    if (!has) continue;
    const level = accounts.filter((other) => other.code !== account.code && account.code.startsWith(other.code)).length + 1;
    rows.push({ code: account.code, name: account.name, level, ...roundRow(sum) });
  }
  const totals = zero();
  for (const row of rows.filter((r) => r.level === 1)) {
    for (const key of Object.keys(totals) as Array<keyof typeof totals>) totals[key] += row[key];
  }
  return { rows, totals: roundRow(totals) };
}

function roundRow<T extends Record<string, number>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out) as Array<keyof T>) (out[key] as number) = roundMoney(out[key] as number);
  return out;
}
