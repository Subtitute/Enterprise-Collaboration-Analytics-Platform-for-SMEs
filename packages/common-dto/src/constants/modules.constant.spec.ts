import { parseEnabledModules } from './modules.constant';

/** 11/12/2026: doc ECAP_MODULES - xem chu thich tai modules.constant.ts. */
describe('parseEnabledModules', () => {
  it('giu thu tu chuan, bo ten la, khoang trang va trung lap', () => {
    expect(parseEnabledModules(' accounting, CRM ,demo,crm,hrm')).toEqual(['crm', 'hrm', 'accounting']);
  });

  it('chuoi rong hoac khong dat thi moi module tuy chon deu tat', () => {
    expect(parseEnabledModules('')).toEqual([]);
    expect(parseEnabledModules(undefined)).toEqual([]);
  });

  it('luong chi bat khi nhan su cung bat', () => {
    expect(parseEnabledModules('payroll')).toEqual([]);
    expect(parseEnabledModules('hrm,payroll')).toEqual(['hrm', 'payroll']);
  });
});
