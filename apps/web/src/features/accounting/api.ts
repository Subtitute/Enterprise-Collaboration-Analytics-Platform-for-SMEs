import { apiClient } from '@/lib/api-client';

/** 10/12/2026: API ke toan (accounting-service, Technical_Spec.md muc 35). */

export type BalanceSide = 'DEBIT' | 'CREDIT' | 'BOTH' | 'NONE';
export type PartnerKind = 'CUSTOMER' | 'SUPPLIER' | 'EMPLOYEE' | 'OTHER';
export type VoucherType = 'RECEIPT' | 'PAYMENT' | 'BANK_IN' | 'BANK_OUT' | 'SALES' | 'PURCHASE' | 'GENERAL' | 'CLOSING';
export type VoucherStatus = 'DRAFT' | 'POSTED' | 'VOID' | 'DISMISSED';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'CANCELLED';

export interface Account {
  id: string;
  code: string;
  name: string;
  balanceSide: BalanceSide;
  tracksPartner: boolean;
  isActive: boolean;
  isSystem: boolean;
  parentCode: string | null;
  level: number;
  postable: boolean;
}

export interface Partner {
  id: string;
  code: string;
  name: string;
  kind: PartnerKind;
  taxCode: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  externalRef: string | null;
  isActive: boolean;
}

export interface VoucherLine {
  id?: string;
  lineNo?: number;
  debitAccount: string;
  creditAccount: string;
  amount: number;
  debitPartnerId?: string | null;
  creditPartnerId?: string | null;
  description?: string | null;
}

export interface Voucher {
  id: string;
  type: VoucherType;
  number: string | null;
  voucherDate: string;
  description: string;
  partnerId: string | null;
  status: VoucherStatus;
  source: string;
  invoiceId: string | null;
  totalAmount: number;
  postedAt: string | null;
  voidReason: string | null;
  lines?: VoucherLine[];
}

export interface VoucherInput {
  type: VoucherType;
  date: string;
  description: string;
  partnerId?: string;
  invoiceId?: string;
  lines: VoucherLine[];
  post?: boolean;
}

export interface InvoiceLine {
  description: string;
  unit: string | null;
  quantity: number;
  unitPrice: number;
  vatRate: number;
}

export interface Invoice {
  id: string;
  series: string;
  number: number | null;
  displayNumber: string | null;
  invoiceDate: string;
  dueDate: string | null;
  partnerId: string;
  buyerName: string;
  buyerTaxCode: string | null;
  buyerAddress: string | null;
  lines: InvoiceLine[];
  revenueAccount: string;
  subtotal: number;
  vatAmount: number;
  total: number;
  status: InvoiceStatus;
  source: string;
  note: string | null;
  paidAmount: number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID' | null;
  cancelReason: string | null;
}

export interface InvoiceInput {
  invoiceDate: string;
  dueDate?: string;
  partnerId: string;
  revenueAccount?: string;
  note?: string;
  lines: InvoiceLine[];
}

export interface AccountMapping {
  cash: string;
  bank: string;
  receivable: string;
  payable: string;
  revenue: string;
  vatOutput: string;
  vatInput: string;
  salaryExpense: string;
  salaryPayable: string;
  socialInsurance: string;
  healthInsurance: string;
  unemploymentInsurance: string;
  unionFee: string;
  personalIncomeTax: string;
}

export interface AccountingSettings {
  companyName: string;
  taxCode: string;
  address: string;
  phone: string;
  bankInfo: string;
  invoiceSeries: string;
  defaultVatRate: number;
  openingDate: string | null;
  accountMapping: AccountMapping;
}

export interface Period {
  month: string;
  status: 'OPEN' | 'CLOSED';
  closedAt: string | null;
  closingVoucherId: string | null;
  posted: number;
  drafts: number;
}

export interface OpeningLine {
  accountCode: string;
  partnerId: string | null;
  debit: number;
  credit: number;
}

export interface BankAccount {
  id: string;
  name: string;
  accountNumber: string;
  bankName: string;
  ledgerAccount: string;
  isActive: boolean;
}

export interface StatementCandidate {
  voucherId: string;
  number: string | null;
  date: string;
  description: string;
  net: number;
}

export interface StatementLine {
  id: string;
  lineDate: string;
  description: string;
  amount: number;
  reference: string | null;
  status: 'UNMATCHED' | 'MATCHED' | 'IGNORED';
  voucherId: string | null;
  candidates: StatementCandidate[];
}

export interface BankSummary {
  statementIn: number;
  statementOut: number;
  booksIn: number;
  booksOut: number;
  difference: number;
  unmatched: number;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

export interface JournalRow {
  voucherId: string;
  date: string;
  number: string;
  description: string;
  lineDescription: string | null;
  debitAccount: string;
  creditAccount: string;
  amount: number;
}

export interface LedgerReport {
  openingBalance: number;
  closingBalance: number;
  totalDebit: number;
  totalCredit: number;
  rows: Array<{ voucherId: string; date: string; number: string; description: string; counterAccount: string; debit: number; credit: number; balance: number }>;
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

export interface TrialBalance {
  rows: TrialBalanceRow[];
  totals: Omit<TrialBalanceRow, 'code' | 'name' | 'level'>;
}

export interface PartnerBalanceRow {
  partnerId: string | null;
  partnerCode: string | null;
  partnerName: string | null;
  openingDebit: number;
  openingCredit: number;
  debit: number;
  credit: number;
  closingDebit: number;
  closingCredit: number;
}

export interface FinancialReport {
  title: string;
  form: string;
  lines: Array<{ code: string; label: string; amount: number; previousAmount: number; bold: boolean }>;
}

export interface AgingReport {
  buckets: Record<'current' | 'd1_30' | 'd31_60' | 'd61_90' | 'over90', number>;
  rows: Array<{ invoiceId: string; displayNumber: string | null; buyerName: string; invoiceDate: string; dueDate: string | null; total: number; outstanding: number; daysOverdue: number; bucket: string }>;
}

const get = async <T>(url: string, params?: object) => (await apiClient.get<T>(url, { params })).data;
const post = async <T>(url: string, body?: object) => (await apiClient.post<T>(url, body ?? {})).data;
const patch = async <T>(url: string, body?: object) => (await apiClient.patch<T>(url, body ?? {})).data;
const put = async <T>(url: string, body?: object) => (await apiClient.put<T>(url, body ?? {})).data;
const del = async (url: string) => {
  await apiClient.delete(url);
};

export const accountingApi = {
  accounts: () => get<Account[]>('/accounting/accounts'),
  createAccount: (body: { code: string; name: string; balanceSide: BalanceSide; tracksPartner: boolean }) => post<Account>('/accounting/accounts', body),
  updateAccount: (id: string, body: Partial<Pick<Account, 'name' | 'balanceSide' | 'tracksPartner' | 'isActive'>>) => patch<Account>(`/accounting/accounts/${id}`, body),
  deleteAccount: (id: string) => del(`/accounting/accounts/${id}`),

  partners: (params?: { kind?: PartnerKind; q?: string }) => get<Partner[]>('/accounting/partners', params),
  createPartner: (body: Partial<Partner>) => post<Partner>('/accounting/partners', body),
  updatePartner: (id: string, body: Partial<Partner>) => patch<Partner>(`/accounting/partners/${id}`, body),

  settings: () => get<AccountingSettings>('/accounting/settings'),
  updateSettings: (body: Partial<AccountingSettings>) => put<AccountingSettings>('/accounting/settings', body),

  vouchers: (params: object) => get<Paginated<Voucher>>('/accounting/vouchers', params),
  voucher: (id: string) => get<Voucher>(`/accounting/vouchers/${id}`),
  createVoucher: (body: VoucherInput) => post<Voucher>('/accounting/vouchers', body),
  updateVoucher: (id: string, body: VoucherInput) => put<Voucher>(`/accounting/vouchers/${id}`, body),
  postVoucher: (id: string) => post<Voucher>(`/accounting/vouchers/${id}/post`),
  voidVoucher: (id: string, reason: string) => post<Voucher>(`/accounting/vouchers/${id}/void`, { reason }),
  deleteVoucher: (id: string) => del(`/accounting/vouchers/${id}`),

  invoices: (params: object) => get<Paginated<Invoice>>('/accounting/invoices', params),
  invoice: (id: string) => get<Invoice>(`/accounting/invoices/${id}`),
  createInvoice: (body: InvoiceInput) => post<Invoice>('/accounting/invoices', body),
  updateInvoice: (id: string, body: InvoiceInput) => put<Invoice>(`/accounting/invoices/${id}`, body),
  deleteInvoice: (id: string) => del(`/accounting/invoices/${id}`),
  issueInvoice: (id: string) => post<Invoice>(`/accounting/invoices/${id}/issue`),
  cancelInvoice: (id: string, reason: string) => post<Invoice>(`/accounting/invoices/${id}/cancel`, { reason }),
  aging: (asOf: string) => get<AgingReport>('/accounting/invoices/aging', { asOf }),

  periods: () => get<Period[]>('/accounting/periods'),
  closePeriod: (month: string) => post<Period[]>(`/accounting/periods/${month}/close`),
  reopenPeriod: (month: string) => post<Period[]>(`/accounting/periods/${month}/reopen`),
  opening: () => get<{ date: string | null; lines: OpeningLine[] }>('/accounting/opening-balances'),
  setOpening: (body: { date: string; lines: OpeningLine[] }) => put('/accounting/opening-balances', body),

  bankAccounts: () => get<BankAccount[]>('/accounting/bank/accounts'),
  createBankAccount: (body: Omit<BankAccount, 'id' | 'isActive'>) => post<BankAccount>('/accounting/bank/accounts', body),
  updateBankAccount: (id: string, body: Partial<BankAccount>) => patch<BankAccount>(`/accounting/bank/accounts/${id}`, body),
  importStatement: (bankAccountId: string, content: string) =>
    post<{ imported: number; skipped: number; autoMatched: number }>('/accounting/bank/statements', { bankAccountId, content }),
  statementLines: (params: { bankAccountId: string; status?: string }) => get<StatementLine[]>('/accounting/bank/lines', params),
  bankSummary: (params: { bankAccountId: string; from: string; to: string }) => get<BankSummary>('/accounting/bank/summary', params),
  autoMatch: (bankAccountId: string) => post<{ matched: number }>(`/accounting/bank/accounts/${bankAccountId}/auto-match`),
  matchLine: (id: string, voucherId: string) => post(`/accounting/bank/lines/${id}/match`, { voucherId }),
  unmatchLine: (id: string) => post(`/accounting/bank/lines/${id}/unmatch`),
  ignoreLine: (id: string) => post(`/accounting/bank/lines/${id}/ignore`),
  voucherFromLine: (id: string, body: { counterAccount: string; partnerId?: string; invoiceId?: string; description?: string }) =>
    post(`/accounting/bank/lines/${id}/voucher`, body),

  journal: (params: { from: string; to: string; page: number; limit: number }) => get<Paginated<JournalRow>>('/accounting/reports/journal', params),
  ledger: (params: { account: string; from: string; to: string; partnerId?: string }) => get<LedgerReport>('/accounting/reports/ledger', params),
  trialBalance: (params: { from: string; to: string }) => get<TrialBalance>('/accounting/reports/trial-balance', params),
  partnerBalances: (params: { account: string; from: string; to: string }) => get<{ rows: PartnerBalanceRow[] }>('/accounting/reports/partner-balances', params),
  balanceSheet: (date: string) => get<FinancialReport>('/accounting/reports/balance-sheet', { date }),
  incomeStatement: (params: { from: string; to: string }) => get<FinancialReport>('/accounting/reports/income-statement', params),
};
