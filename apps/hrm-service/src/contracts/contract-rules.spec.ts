import { LaborContractType } from '../entities/labor-contract.entity';
import { TimesheetDay } from '../timesheets/timesheet-calculator';
import { blendedBaseSalary, pickPayslipContract } from '../payroll/payroll.service';
import {
  ContractLike,
  addMonths,
  contractState,
  earliestLastDay,
  effectiveEndDate,
  findContractTermError,
  noticeRule,
  resolveContractTerms,
  suggestSeverance,
} from './contract-rules';

/** 10/12/2026: quy tac hop dong lao dong, phu luc, bao truoc, tro cap thoi viec. */
describe('contract-rules', () => {
  const contract = (over: Partial<ContractLike> = {}): ContractLike => ({
    type: LaborContractType.FIXED_TERM,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    baseSalary: 10_000_000,
    insuranceSalary: 10_000_000,
    allowances: [],
    status: 'ACTIVE',
    ...over,
  });

  it('cong thang, ngay 31 lui ve cuoi thang', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonths('2026-03-10', -3)).toBe('2025-12-10');
  });

  it('thoi han hop le theo loai hop dong', () => {
    expect(findContractTermError(LaborContractType.INDEFINITE, '2026-01-01', null)).toBeNull();
    expect(findContractTermError(LaborContractType.INDEFINITE, '2026-01-01', '2027-01-01')).toContain('không có ngày kết thúc');
    expect(findContractTermError(LaborContractType.FIXED_TERM, '2026-01-01', null)).toContain('phải có ngày kết thúc');
    expect(findContractTermError(LaborContractType.FIXED_TERM, '2026-01-01', '2028-12-31')).toBeNull();
    expect(findContractTermError(LaborContractType.FIXED_TERM, '2026-01-01', '2029-01-01')).toContain('36 tháng');
    expect(findContractTermError(LaborContractType.SHORT_TERM, '2026-01-01', '2026-03-30')).toBeNull();
    expect(findContractTermError(LaborContractType.SHORT_TERM, '2026-01-01', '2026-03-31')).toContain('3 tháng');
    expect(findContractTermError(LaborContractType.PROBATION, '2026-01-01', '2026-06-29')).toBeNull();
    expect(findContractTermError(LaborContractType.PROBATION, '2026-01-01', '2026-06-30')).toContain('180 ngày');
    expect(findContractTermError(LaborContractType.FIXED_TERM, '2026-05-01', '2026-04-30')).toContain('sau ngày bắt đầu');
  });

  it('dieu khoan tai 1 ngay ap dung phu luc theo ngay hieu luc', () => {
    const appendices = [
      { effectiveDate: '2026-07-01', baseSalary: 12_000_000 },
      { effectiveDate: '2026-04-01', insuranceSalary: 8_000_000, allowances: [{ code: 'PC_XANG', name: 'Xăng', amount: 500_000 }] },
    ];
    expect(resolveContractTerms(contract(), appendices, '2026-03-31')).toEqual({ baseSalary: 10_000_000, insuranceSalary: 10_000_000, allowances: [] });
    expect(resolveContractTerms(contract(), appendices, '2026-06-30').insuranceSalary).toBe(8_000_000);
    expect(resolveContractTerms(contract(), appendices, '2026-07-01')).toMatchObject({ baseSalary: 12_000_000, insuranceSalary: 8_000_000 });
  });

  it('gia han qua phu luc, cham dut som, trang thai suy ra', () => {
    const extended = [{ effectiveDate: '2026-12-01', endDate: '2027-12-31' }];
    expect(effectiveEndDate(contract(), extended)).toBe('2027-12-31');
    expect(effectiveEndDate(contract({ status: 'TERMINATED', terminatedOn: '2026-06-15' }), extended)).toBe('2026-06-15');
    expect(contractState(contract(), [], '2027-01-01')).toBe('EXPIRED');
    expect(contractState(contract(), extended, '2027-01-01')).toBe('ACTIVE');
    expect(contractState(contract(), [], '2025-12-31')).toBe('UPCOMING');
    expect(contractState(contract({ status: 'TERMINATED', terminatedOn: '2026-06-15' }), [], '2026-06-15')).toBe('ACTIVE');
    expect(contractState(contract({ status: 'TERMINATED', terminatedOn: '2026-06-15' }), [], '2026-06-16')).toBe('TERMINATED');
  });

  it('thoi han bao truoc theo Dieu 35', () => {
    expect(noticeRule(contract({ type: LaborContractType.INDEFINITE, endDate: null }))).toEqual({ days: 45, workingDays: false });
    expect(noticeRule(contract())).toEqual({ days: 30, workingDays: false });
    expect(noticeRule(contract({ endDate: '2026-06-30' }))).toEqual({ days: 3, workingDays: true });
    expect(noticeRule(contract({ type: LaborContractType.PROBATION }))).toEqual({ days: 0, workingDays: false });
    expect(earliestLastDay('2026-12-10', { days: 45, workingDays: false })).toBe('2027-01-24');
    expect(earliestLastDay('2026-12-10', { days: 3, workingDays: true })).toBe('2026-12-15');
  });

  it('tro cap thoi viec chi tinh thoi gian khong dong BHTN, can du 12 thang', () => {
    const history = [
      contract({ type: LaborContractType.PROBATION, startDate: '2024-01-01', endDate: '2024-02-29', insuranceSalary: 0 }),
      contract({ type: LaborContractType.INDEFINITE, startDate: '2024-03-01', endDate: null }),
    ];
    const result = suggestSeverance(history, '2026-12-31', 20_000_000);
    expect(result.uninsuredMonths).toBeCloseTo(2, 0);
    expect(result.years).toBe(0.5);
    expect(result.amount).toBe(5_000_000);
    expect(suggestSeverance([history[0]], '2024-02-29', 20_000_000).amount).toBe(0);
  });

  it('phieu luong dung hop dong hieu luc cuoi thang, luong binh quan theo ngay cong khi doi giua thang', () => {
    const probation = { contract: { ...contract({ type: LaborContractType.PROBATION, startDate: '2026-11-01', endDate: '2026-12-15', baseSalary: 8_500_000 }), id: 'p' }, appendices: [] };
    const official = { contract: { ...contract({ type: LaborContractType.INDEFINITE, startDate: '2026-12-16', endDate: null }), id: 'o' }, appendices: [] };
    const items = [probation, official] as never[];
    expect((pickPayslipContract(items, '2026-12-01', '2026-12-31') as unknown as typeof official).contract.id).toBe('o');
    const days = [
      { date: '2026-12-01', workValue: 1 },
      { date: '2026-12-15', workValue: 1 },
      { date: '2026-12-16', workValue: 1 },
      { date: '2026-12-17', workValue: 0 },
    ] as TimesheetDay[];
    expect(blendedBaseSalary(items, days, 0)).toBeCloseTo((8_500_000 * 2 + 10_000_000) / 3, 3);
    expect(blendedBaseSalary(items, [], 7)).toBe(7);
  });
});
