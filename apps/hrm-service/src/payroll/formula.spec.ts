import { FormulaError, collectVariables, evaluateFormula, parseFormula, roundHalfAwayFromZero } from './formula';

/** 10/12/2026: bo dich cong thuc luong. */
describe('formula', () => {
  const run = (source: string, vars: Record<string, number> = {}) =>
    evaluateFormula(parseFormula(source), {
      resolve: (name) => {
        if (!(name in vars)) throw new FormulaError(`Biến không xác định: ${name}`);
        return vars[name];
      },
      progressiveTax: (income) => income * 0.1,
    });

  it('tinh dung thu tu uu tien va dau ngoac', () => {
    expect(run('1 + 2 * 3')).toBe(7);
    expect(run('(1 + 2) * 3')).toBe(9);
    expect(run('-2 * -3')).toBe(6);
    expect(run('10 - 4 - 3')).toBe(3);
    expect(run('12 / 4 / 3')).toBe(1);
  });

  it('doc so phan tram va bien khong phan biet hoa thuong', () => {
    expect(run('luong_co_ban * 8%', { LUONG_CO_BAN: 10_000_000 })).toBe(800_000);
  });

  it('ham IF/MIN/MAX/ROUND/ABS chap nhan ca dau ; va ,', () => {
    expect(run('IF(A > 5; 1; 2)', { A: 6 })).toBe(1);
    expect(run('IF(A >= 5, 1, 2)', { A: 4 })).toBe(2);
    expect(run('MIN(3; 1; 2) + MAX(3, 7)')).toBe(8);
    expect(run('ROUND(2.5) + ROUND(-2.5)')).toBe(0);
    expect(run('ROUND(1234567; -3)')).toBe(1_235_000);
    expect(run('ABS(-4)')).toBe(4);
    expect(run('THUE_LUY_TIEN(1000)')).toBe(100);
  });

  it('so sanh tra 1/0, IF chi tinh nhanh duoc chon', () => {
    expect(run('(2 = 2) + (2 <> 2) + (1 < 2) + (2 <= 1)')).toBe(2);
    expect(run('IF(X = 0; 0; 100 / X)', { X: 0 })).toBe(0);
  });

  it('bao loi chia cho 0, bien la, ham la, sai cu phap', () => {
    expect(() => run('1 / 0')).toThrow('Chia cho 0');
    expect(() => run('KHONG_CO + 1')).toThrow('Biến không xác định');
    expect(() => parseFormula('SQRT(4)')).toThrow('Hàm không được hỗ trợ');
    expect(() => parseFormula('(1 + 2')).toThrow('Thiếu ")"');
    expect(() => parseFormula('1 +')).toThrow(FormulaError);
    expect(() => parseFormula('1 2')).toThrow('Thừa');
    expect(() => parseFormula('IF(1; 2)')).toThrow('nhận 3 tham số');
    expect(() => parseFormula('A $ B')).toThrow('Ký tự không hợp lệ');
    expect(() => parseFormula('   ')).toThrow('không được để trống');
  });

  it('chan cong thuc long qua sau (khong de tran stack)', () => {
    expect(() => parseFormula(`${'('.repeat(100)}1${')'.repeat(100)}`)).toThrow('lồng nhau quá sâu');
  });

  it('liet ke bien, bo qua ten ham', () => {
    expect([...collectVariables(parseFormula('IF(A > B; MIN(C; 1); D)'))].sort()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('lam tron 0.5 ra xa 0 va khong lech vi sai so nhi phan', () => {
    expect(roundHalfAwayFromZero(1.005, 2)).toBe(1.01);
    expect(roundHalfAwayFromZero(-1.5)).toBe(-2);
    expect(roundHalfAwayFromZero(1_136_363.6)).toBe(1_136_364);
  });
});
