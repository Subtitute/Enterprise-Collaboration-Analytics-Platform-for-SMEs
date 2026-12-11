import { parseAmount, parseDate, parseStatementCsv, splitCsvLine } from './statement-parser';

// 10/12/2026: doc sao ke CSV cua nhieu ngan hang.
describe('statement-parser', () => {
  it('so tien kieu VN va quoc te, am/ngoac', () => {
    expect(parseAmount('1.500.000')).toBe(1_500_000);
    expect(parseAmount('1,500,000')).toBe(1_500_000);
    expect(parseAmount('1.234.567,50')).toBe(1_234_567.5);
    expect(parseAmount('1,234,567.5')).toBe(1_234_567.5);
    expect(parseAmount('-200.000')).toBe(-200_000);
    expect(parseAmount('(200.000)')).toBe(-200_000);
    expect(parseAmount('abc')).toBeNull();
  });

  it('ngay dd/mm/yyyy va yyyy-mm-dd, loai ngay khong ton tai', () => {
    expect(parseDate('05/12/2026')).toBe('2026-12-05');
    expect(parseDate('5-1-2026 08:30')).toBe('2026-01-05');
    expect(parseDate('2026-12-05')).toBe('2026-12-05');
    expect(parseDate('31/02/2026')).toBeNull();
  });

  it('dau ngoac kep chua dau phan cach', () => {
    expect(splitCsvLine('a,"b, c",d', ',')).toEqual(['a', 'b, c', 'd']);
  });

  it('cap cot Ghi no/Ghi co, phan cach ; va tieu de co dau', () => {
    const csv = '﻿Ngày giao dịch;Số tham chiếu;Nội dung;Ghi nợ;Ghi có\n01/12/2026;FT001;KH A thanh toan HD-0000001;;11.000.000\n02/12/2026;FT002;Tra tien NCC;5.000.000;\n';
    expect(parseStatementCsv(csv)).toEqual({
      lines: [
        { date: '2026-12-01', description: 'KH A thanh toan HD-0000001', amount: 11_000_000, reference: 'FT001' },
        { date: '2026-12-02', description: 'Tra tien NCC', amount: -5_000_000, reference: 'FT002' },
      ],
    });
  });

  it('cot so tien co dau; bao loi thieu cot ngay', () => {
    expect(parseStatementCsv('Date,Description,Amount\n2026-12-03,Lai tien gui,"12,345"')).toEqual({
      lines: [{ date: '2026-12-03', description: 'Lai tien gui', amount: 12_345, reference: null }],
    });
    expect(parseStatementCsv('Noi dung,So tien\nabc,100')).toEqual({ error: expect.stringContaining('ngày') });
  });
});
