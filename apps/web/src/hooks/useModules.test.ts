import { describe, expect, it } from 'vitest';
import { isModuleEnabled } from './useModules';

// 11/12/2026: module tuy chon (ECAP_MODULES) - xem chu thich tai useModules.ts.
describe('isModuleEnabled', () => {
  it('chua tai xong danh sach thi coi nhu bat (menu khong nhay)', () => {
    expect(isModuleEnabled(undefined, 'crm')).toBe(true);
  });

  it('mang module can bat tat ca', () => {
    expect(isModuleEnabled(['crm', 'inventory'], ['inventory', 'crm'])).toBe(true);
    expect(isModuleEnabled(['inventory'], ['inventory', 'crm'])).toBe(false);
    expect(isModuleEnabled([], 'hrm')).toBe(false);
  });
});
