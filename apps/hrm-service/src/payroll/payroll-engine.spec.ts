import { LaborContractType } from '../entities/labor-contract.entity';
import { SalaryComponentKind } from '../entities/salary-component.entity';
import { TimesheetDay, TimesheetRow } from '../timesheets/timesheet-calculator';
import { BUILTIN_VARIABLE_CODES, DEFAULT_COMPONENTS, DEFAULT_PARAMETERS, buildPayslipVariables, splitOvertimeHours } from './payroll-catalog';
import { buildTaxBrackets, computePayslip, findComponentsError, progressiveTax, resolveParameters } from './payroll-engine';

/** 10/12/2026: tinh luong - doi chieu voi phieu luong tinh tay theo bo cong thuc mac dinh. */
describe('payroll-engine', () => {
  const DEC_2026 = resolveParameters(DEFAULT_PARAMETERS, '2026-12-31');
  const brackets = buildTaxBrackets(DEC_2026);

  const row = (paidDays: number): TimesheetRow =>
    ({ userId: 'u1', paidDays, actualDays: paidDays, offDayWorkDays: 0, paidLeaveDays: 0, unpaidLeaveDays: 0, paidHolidayDays: 0, absentDays: 0, lateCount: 0, earlyLeaveCount: 0 }) as TimesheetRow;
  const otDay = (date: string, otHours: number, isWorkingDay = true, holidayName: string | null = null) =>
    ({ date, otHours, isWorkingDay, holidayName, workValue: 1 }) as TimesheetDay;

  const variables = (opts: { base: number; insurance: number; paidDays?: number; days?: TimesheetDay[]; dependents?: number; type?: LaborContractType; allowance?: number }) =>
    buildPayslipVariables({
      terms: { baseSalary: opts.base, insuranceSalary: opts.insurance, allowances: opts.allowance ? [{ code: 'PC_AN_TRUA', name: 'Ăn trưa', amount: opts.allowance }] : [] },
      contractType: opts.type ?? LaborContractType.INDEFINITE,
      row: row(opts.paidDays ?? 22),
      days: opts.days ?? [],
      standardDays: 22,
      hoursPerDay: 8,
      dependents: opts.dependents ?? 0,
      manual: { THUONG: 0, KHAU_TRU_KHAC: 0 },
      severance: 0,
      unusedLeaveAmount: 0,
      params: DEC_2026,
    });

  const amount = (result: ReturnType<typeof computePayslip>, code: string) => result.lines.find((line) => line.code === code)?.amount;

  it('tham so lay theo ngay hieu luc: muc tham chieu, LTTV vung, bieu thue', () => {
    expect(DEC_2026.LUONG_THAM_CHIEU).toBe(2_530_000);
    expect(DEC_2026.LUONG_TOI_THIEU_VUNG).toBe(5_310_000);
    expect(DEC_2026.GIAM_TRU_BAN_THAN).toBe(15_500_000);
    expect(brackets).toHaveLength(5);
    const jun2026 = resolveParameters(DEFAULT_PARAMETERS, '2026-06-30');
    expect(jun2026.LUONG_THAM_CHIEU).toBe(2_340_000);
    const dec2025 = resolveParameters(DEFAULT_PARAMETERS, '2025-12-31');
    expect(buildTaxBrackets(dec2025)).toHaveLength(7);
    expect(dec2025.GIAM_TRU_PHU_THUOC).toBe(4_400_000);
    expect(resolveParameters([...DEFAULT_PARAMETERS, { code: 'VUNG_DOANH_NGHIEP', effectiveFrom: '2026-01-01', value: 2 }], '2026-12-31').LUONG_TOI_THIEU_VUNG).toBe(4_730_000);
    expect(resolveParameters(DEFAULT_PARAMETERS, '2027-01-01').LUONG_TOI_THIEU_VUNG).toBe(5_700_000);
  });

  it('thue luy tien tung phan bieu 5 bac', () => {
    expect(progressiveTax(0, brackets)).toBe(0);
    expect(progressiveTax(10_000_000, brackets)).toBe(500_000);
    expect(progressiveTax(22_572_727, brackets)).toBeCloseTo(1_757_272.7, 1);
    // 10tr*5% + 20tr*10% + 30tr*20% + 40tr*30% + 20tr*35%
    expect(progressiveTax(120_000_000, brackets)).toBe(500_000 + 2_000_000 + 6_000_000 + 12_000_000 + 7_000_000);
  });

  it('bo thanh phan mac dinh hop le', () => {
    const known = new Set([...BUILTIN_VARIABLE_CODES, ...DEFAULT_PARAMETERS.map((p) => p.code)]);
    expect(findComponentsError(DEFAULT_COMPONENTS, known)).toBeNull();
  });

  it('phieu luong 15tr, 1 nguoi phu thuoc: khong phat sinh thue', () => {
    const result = computePayslip(DEFAULT_COMPONENTS, variables({ base: 15_000_000, insurance: 15_000_000, allowance: 730_000, dependents: 1 }), brackets);
    expect(result.gross).toBe(15_730_000);
    expect(amount(result, 'BHXH_NLD')).toBe(1_200_000);
    expect(amount(result, 'BHYT_NLD')).toBe(225_000);
    expect(amount(result, 'BHTN_NLD')).toBe(150_000);
    expect(amount(result, 'THUE_TNCN')).toBe(0);
    expect(result.net).toBe(14_155_000);
    expect(result.employerCost).toBe(15_730_000 + 2_625_000 + 450_000 + 150_000 + 300_000);
  });

  it('phieu luong 40tr co 10 gio OT ngay thuong: phan phu troi OT mien thue', () => {
    const days = [otDay('2026-12-03', 6), otDay('2026-12-04', 4)];
    const result = computePayslip(DEFAULT_COMPONENTS, variables({ base: 40_000_000, insurance: 40_000_000, days }), brackets);
    expect(amount(result, 'LUONG_TANG_CA')).toBe(2_272_727);
    expect(amount(result, 'PHU_TROI_TANG_CA')).toBe(1_136_364);
    expect(result.gross).toBe(43_409_091);
    expect(result.taxableIncome).toBe(42_272_727);
    expect(amount(result, 'THUE_TNCN')).toBe(1_757_273);
    expect(result.deductions).toBe(4_200_000 + 1_757_273);
    expect(result.net).toBe(37_451_818);
  });

  it('luong dong BH vuot tran: BHXH/BHYT tinh tren 20 lan muc tham chieu', () => {
    const result = computePayslip(DEFAULT_COMPONENTS, variables({ base: 80_000_000, insurance: 80_000_000 }), brackets);
    expect(amount(result, 'LUONG_TINH_BH')).toBe(50_600_000);
    expect(amount(result, 'BHXH_NLD')).toBe(4_048_000);
    expect(amount(result, 'BHTN_NLD')).toBe(800_000);
  });

  it('nghi khong huong luong tu 14 ngay: khong dong bao hiem thang do', () => {
    const result = computePayslip(DEFAULT_COMPONENTS, variables({ base: 22_000_000, insurance: 22_000_000, paidDays: 8 }), brackets);
    expect(amount(result, 'LUONG_THOI_GIAN')).toBe(8_000_000);
    expect(amount(result, 'BHXH_NLD')).toBe(0);
    expect(amount(result, 'BHXH_DN')).toBe(0);
  });

  it('hop dong duoi 3 thang: khau tru 10% khi thu nhap tu 2 trieu', () => {
    const result = computePayslip(DEFAULT_COMPONENTS, variables({ base: 5_000_000, insurance: 0, type: LaborContractType.SHORT_TERM }), brackets);
    expect(amount(result, 'THUE_TNCN')).toBe(500_000);
    expect(amount(result, 'BHXH_NLD')).toBe(0);
  });

  it('chia gio OT theo loai ngay: le > ngay nghi > ngay thuong', () => {
    expect(splitOvertimeHours([otDay('a', 2), otDay('b', 3, false), otDay('c', 4, false, 'Tết'), otDay('d', 0)])).toEqual({ weekday: 2, weekend: 3, holiday: 4 });
  });

  it('phu cap PC_* nhan vien khong co thi bang 0', () => {
    const components = [{ code: 'AN_TRUA', name: 'Ăn trưa', kind: SalaryComponentKind.EARNING, formula: 'PC_AN_TRUA', taxable: false }];
    expect(computePayslip(components, variables({ base: 1, insurance: 0 }), brackets).gross).toBe(0);
    expect(computePayslip(components, variables({ base: 1, insurance: 0, allowance: 730_000 }), brackets).gross).toBe(730_000);
  });

  it('phat hien vong lap, bien la, ma trung bien he thong', () => {
    const known = new Set(['LUONG_CO_BAN']);
    const e = (code: string, formula: string, kind = SalaryComponentKind.EARNING) => ({ code, name: code, kind, formula, taxable: true });
    expect(findComponentsError([e('A', 'B + 1'), e('B', 'A + 1')], known)).toContain('Vòng lặp công thức');
    expect(findComponentsError([e('A', 'TONG_THU_NHAP * 0.1')], known)).toContain('Vòng lặp công thức');
    expect(findComponentsError([e('A', 'X + 1')], known)).toContain('Biến không xác định: X');
    expect(findComponentsError([e('LUONG_CO_BAN', '1')], known)).toContain('trùng với tên biến');
    expect(findComponentsError([e('PC_X', '1')], known)).toContain('PC_');
    expect(findComponentsError([e('A', '1'), e('A', '2')], known)).toContain('bị trùng');
    expect(findComponentsError([e('A', 'LUONG_CO_BAN'), e('T', 'TONG_THU_NHAP * 0.1', SalaryComponentKind.DEDUCTION)], known)).toBeNull();
  });

  it('loi khi tinh mang ma thanh phan gay loi', () => {
    const components = [{ code: 'X', name: 'X', kind: SalaryComponentKind.EARNING, formula: 'LUONG_CO_BAN / NGAY_KHONG_HUONG_LUONG', taxable: true }];
    expect(() => computePayslip(components, variables({ base: 1, insurance: 0 }), brackets)).toThrow('[X] Chia cho 0');
  });
});
