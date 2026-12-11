import { TT133_ACCOUNTS, parentCodeOf } from './chart-catalog';
import {
  BalanceFact,
  ChartIndex,
  EntryLineInput,
  closingEntries,
  ledgerRows,
  normalizeLines,
  openingError,
  trialBalance,
} from './ledger-rules';
import { BALANCE_SHEET, INCOME_STATEMENT, evaluateReport } from './report-templates';

// 10/12/2026: kiem thu lo-gic so cai cua accounting-service (khong DB).
const chart = new ChartIndex(TT133_ACCOUNTS.map((a) => ({ ...a, tracksPartner: !!a.tracksPartner, isActive: true })));
const P = { khach: 'kh-1', ncc: 'ncc-1', nv: 'nv-1' };

/** Gop dong so cai thanh facts (khong co so du dau truoc ky trong kich ban). */
function toFacts(rows: Array<{ accountCode: string; partnerId: string | null; debit: number; credit: number }>, openingRows = rows.slice(0, 0)): BalanceFact[] {
  const map = new Map<string, BalanceFact>();
  const key = (r: { accountCode: string; partnerId: string | null }) => `${r.accountCode}|${r.partnerId ?? ''}`;
  for (const r of openingRows) {
    const f = map.get(key(r)) ?? { accountCode: r.accountCode, partnerId: r.partnerId, openingNet: 0, debit: 0, credit: 0 };
    f.openingNet += r.debit - r.credit;
    map.set(key(r), f);
  }
  for (const r of rows) {
    const f = map.get(key(r)) ?? { accountCode: r.accountCode, partnerId: r.partnerId, openingNet: 0, debit: 0, credit: 0 };
    f.debit += r.debit;
    f.credit += r.credit;
    map.set(key(r), f);
  }
  return [...map.values()];
}

function post(type: Parameters<typeof normalizeLines>[0], lines: EntryLineInput[], partner: string | null = null) {
  const result = normalizeLines(type, lines, chart, partner);
  if ('error' in result) throw new Error(result.error);
  return ledgerRows(result.lines);
}

describe('ChartIndex / danh muc TT133', () => {
  it('tai khoan co tai khoan con thi khong hach toan truc tiep', () => {
    expect(chart.isPostable('111')).toBe(false);
    expect(chart.isPostable('1111')).toBe(true);
    expect(chart.isPostable('131')).toBe(true);
    expect(chart.isPostable('3331')).toBe(false);
    expect(chart.isPostable('33311')).toBe(true);
    expect(parentCodeOf('33311', TT133_ACCOUNTS.map((a) => a.code))).toBe('3331');
  });

  it('ma tai khoan khong trung', () => {
    const codes = TT133_ACCOUNTS.map((a) => a.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('normalizeLines', () => {
  it('loi: tai khoan tong hop, trung No/Co, so tien <= 0, thieu doi tuong, sai loai chung tu', () => {
    expect(normalizeLines('GENERAL', [], chart, null)).toEqual({ error: expect.stringContaining('ít nhất một dòng') });
    expect(normalizeLines('GENERAL', [{ debitAccount: '111', creditAccount: '5111', amount: 10 }], chart, null)).toEqual({ error: expect.stringContaining('tài khoản tổng hợp') });
    expect(normalizeLines('GENERAL', [{ debitAccount: '1111', creditAccount: '1111', amount: 10 }], chart, null)).toEqual({ error: expect.stringContaining('khác nhau') });
    expect(normalizeLines('GENERAL', [{ debitAccount: '1111', creditAccount: '5111', amount: 0 }], chart, null)).toEqual({ error: expect.stringContaining('lớn hơn 0') });
    expect(normalizeLines('GENERAL', [{ debitAccount: '131', creditAccount: '5111', amount: 10 }], chart, null)).toEqual({ error: expect.stringContaining('đối tượng công nợ') });
    expect(normalizeLines('RECEIPT', [{ debitAccount: '1121', creditAccount: '131', amount: 10 }], chart, P.khach)).toEqual({ error: expect.stringContaining('111') });
    expect(normalizeLines('BANK_OUT', [{ debitAccount: '331', creditAccount: '1111', amount: 10 }], chart, P.ncc)).toEqual({ error: expect.stringContaining('112') });
  });

  it('doi tuong mac dinh cua chung tu chi gan vao ben co theo doi cong no; lam tron 2 chu so', () => {
    const result = normalizeLines('RECEIPT', [{ debitAccount: '1111', creditAccount: '131', amount: 1000.005 }], chart, P.khach);
    expect(result).toEqual({
      lines: [expect.objectContaining({ debitPartnerId: null, creditPartnerId: P.khach, amount: 1000.01, lineNo: 1 })],
    });
  });

  it('so du dau phai can No = Co', () => {
    expect(openingError([{ accountCode: '1111', debit: 100, credit: 0 }, { accountCode: '4111', debit: 0, credit: 90 }], chart)).toContain('phải bằng');
    expect(openingError([{ accountCode: '1111', debit: 100, credit: 0 }, { accountCode: '4111', debit: 0, credit: 100 }], chart)).toBeNull();
    expect(openingError([{ accountCode: '131', debit: 100, credit: 0 }], chart)).toContain('đối tượng');
  });
});

describe('closingEntries', () => {
  it('doanh thu, chi phi ve 911; lai ve 4212; thang 1 chuyen 4212 nam truoc sang 4211', () => {
    const lines = closingEntries(
      [
        { accountCode: '5111', debit: 0, credit: 100 },
        { accountCode: '632', debit: 60, credit: 0 },
        { accountCode: '6422', debit: 15, credit: 0 },
        { accountCode: '1111', debit: 500, credit: 0 },
      ],
      40,
    );
    expect(lines).toEqual([
      expect.objectContaining({ debitAccount: '5111', creditAccount: '911', amount: 100 }),
      expect.objectContaining({ debitAccount: '911', creditAccount: '632', amount: 60 }),
      expect.objectContaining({ debitAccount: '911', creditAccount: '6422', amount: 15 }),
      expect.objectContaining({ debitAccount: '911', creditAccount: '4212', amount: 25 }),
      expect.objectContaining({ debitAccount: '4212', creditAccount: '4211', amount: 40 }),
    ]);
  });

  it('lo thi No 4212 / Co 911', () => {
    expect(closingEntries([{ accountCode: '6422', debit: 30, credit: 0 }])).toContainEqual(
      expect.objectContaining({ debitAccount: '4212', creditAccount: '911', amount: 30 }),
    );
  });
});

describe('kich ban so sach day du', () => {
  // So du dau: tien mat 500tr, khach A no 50tr, nha cung cap duoc tra truoc 0, von gop 550tr.
  const opening = [
    { accountCode: '1111', partnerId: null, debit: 500_000_000, credit: 0 },
    { accountCode: '131', partnerId: P.khach, debit: 50_000_000, credit: 0 },
    { accountCode: '4111', partnerId: null, debit: 0, credit: 550_000_000 },
  ];
  const rows = [
    // Ban hang 100tr + VAT 10%, chua thu tien.
    ...post('SALES', [
      { debitAccount: '131', creditAccount: '5111', amount: 100_000_000 },
      { debitAccount: '131', creditAccount: '33311', amount: 10_000_000 },
    ], P.khach),
    // Gia von 60tr.
    ...post('GENERAL', [{ debitAccount: '632', creditAccount: '156', amount: 60_000_000 }]),
    // Mua hang 80tr chua tra (co VAT 8tr).
    ...post('PURCHASE', [
      { debitAccount: '156', creditAccount: '331', amount: 80_000_000 },
      { debitAccount: '1331', creditAccount: '331', amount: 8_000_000 },
    ], P.ncc),
    // Khach tra 70tr bang tien mat (con no 90tr); tra truoc them cho NCC 100tr (du No 331 = 12tr).
    ...post('RECEIPT', [{ debitAccount: '1111', creditAccount: '131', amount: 70_000_000 }], P.khach),
    ...post('PAYMENT', [{ debitAccount: '331', creditAccount: '1111', amount: 100_000_000 }], P.ncc),
    // Luong 20tr, BHXH NLD 1.6tr, thue TNCN 0.4tr, DN dong BHXH 3.5tr.
    ...post('GENERAL', [
      { debitAccount: '6422', creditAccount: '334', amount: 20_000_000 },
      { debitAccount: '334', creditAccount: '3383', amount: 1_600_000 },
      { debitAccount: '334', creditAccount: '3335', amount: 400_000 },
      { debitAccount: '6422', creditAccount: '3383', amount: 3_500_000 },
    ], P.nv),
  ];

  it('bang can doi tai khoan: tong No = tong Co o ca 3 cot; 131/331 tach du No, du Co', () => {
    const { rows: tb, totals } = trialBalance(toFacts(rows, opening), chart);
    expect(totals.openingDebit).toBe(totals.openingCredit);
    expect(totals.debit).toBe(totals.credit);
    expect(totals.closingDebit).toBe(totals.closingCredit);
    expect(tb.find((r) => r.code === '131')).toMatchObject({ closingDebit: 90_000_000, closingCredit: 0 });
    expect(tb.find((r) => r.code === '331')).toMatchObject({ closingDebit: 12_000_000, closingCredit: 0 });
    expect(tb.find((r) => r.code === '111')).toMatchObject({ level: 1, closingDebit: 470_000_000 });
  });

  it('B02: loi nhuan = 100 - 60 - 23.5 = 16.5tr; B01a can doi truoc va sau ket chuyen', () => {
    const facts = toFacts(rows, opening);
    const income = evaluateReport(INCOME_STATEMENT, facts);
    const amount = (code: string, report = income) => report.lines.find((l) => l.code === code)!.amount;
    expect(amount('01')).toBe(100_000_000);
    expect(amount('11')).toBe(60_000_000);
    expect(amount('24')).toBe(23_500_000);
    expect(amount('60')).toBe(16_500_000);

    const sheetBefore = evaluateReport(BALANCE_SHEET, facts);
    expect(amount('200', sheetBefore)).toBe(amount('500', sheetBefore));
    expect(amount('417', sheetBefore)).toBe(16_500_000);
    expect(amount('132', sheetBefore)).toBe(12_000_000);

    // Ket chuyen roi lap lai: 5xx-8xx ve 0, 4212 nhan dung loi nhuan, bang can doi van can.
    const movements = new Map<string, { accountCode: string; debit: number; credit: number }>();
    for (const r of rows) {
      const m = movements.get(r.accountCode) ?? { accountCode: r.accountCode, debit: 0, credit: 0 };
      m.debit += r.debit;
      m.credit += r.credit;
      movements.set(r.accountCode, m);
    }
    const closing = post('CLOSING', closingEntries([...movements.values()]));
    const after = evaluateReport(BALANCE_SHEET, toFacts([...rows, ...closing], opening));
    expect(amount('200', after)).toBe(amount('500', after));
    expect(amount('417', after)).toBe(16_500_000);
    expect(closing).toContainEqual({ accountCode: '4212', partnerId: null, debit: 0, credit: 16_500_000 });
  });
});
