import { DEFAULT_ROLE_PERMISSIONS, DEFAULT_ROLE_SCOPE, DefaultRoleName, PERMISSIONS } from '../enums/permission.enum';
import {
  hasOrganizationScope,
  normalizeVietnamesePhone,
  resolveDataScope,
  roleLevelFromScope,
  scopeDepartmentIds,
  widestDataScope,
} from './data-scope';

/** 08/12/2026: pham vi gan vao vai tro (ky trong JWT) - xem chu thich tai data-scope.ts. */
describe('resolveDataScope', () => {
  it('pham vi toan doanh nghiep khong can phong ban', () => {
    expect(resolveDataScope({ dataScope: 'organization', departmentIds: [] })).toBe('organization');
  });

  it('pham vi phong ban can it nhat 1 phong ban, khong co thi chi con du lieu cua minh', () => {
    expect(resolveDataScope({ dataScope: 'department', departmentIds: ['d1', 'd2'] })).toBe('department');
    expect(resolveDataScope({ dataScope: 'department', departmentIds: [] })).toBe('self');
    expect(resolveDataScope({ dataScope: 'department', departmentId: 'd1' })).toBe('department');
  });

  it('thieu thong tin -> self', () => {
    expect(resolveDataScope(undefined)).toBe('self');
    expect(resolveDataScope({ dataScope: 'self', departmentIds: ['d1'] })).toBe('self');
    expect(resolveDataScope({ departmentId: 'd1' })).toBe('self');
    expect(hasOrganizationScope(null)).toBe(false);
  });

  it('scopeDepartmentIds uu tien danh sach (ca phong con), token cu chi co departmentId', () => {
    expect(scopeDepartmentIds({ departmentIds: ['d1', 'd2'], departmentId: 'd1' })).toEqual(['d1', 'd2']);
    expect(scopeDepartmentIds({ departmentId: 'd1' })).toEqual(['d1']);
    expect(scopeDepartmentIds({})).toEqual([]);
  });
});

describe('widestDataScope + roleLevelFromScope', () => {
  it('lay pham vi rong nhat, rong -> self', () => {
    expect(widestDataScope(['self', 'department'])).toBe('department');
    expect(widestDataScope(['department', 'organization', 'self'])).toBe('organization');
    expect(widestDataScope([])).toBe('self');
    expect(widestDataScope([null, undefined])).toBe('self');
  });

  it('muc vai tro suy tu pham vi', () => {
    expect(roleLevelFromScope('organization')).toBe('ORG_ADMIN');
    expect(roleLevelFromScope('department')).toBe('MANAGER');
    expect(roleLevelFromScope('self')).toBe('EMPLOYEE');
  });
});

describe('vai tro mac dinh', () => {
  it('Giam doc xem toan doanh nghiep nhung khong giu quyen quan tri he thong', () => {
    const director = DEFAULT_ROLE_PERMISSIONS[DefaultRoleName.DIRECTOR];
    expect(DEFAULT_ROLE_SCOPE[DefaultRoleName.DIRECTOR]).toBe('organization');
    expect(director).toContain(PERMISSIONS.LEAVE_REQUEST_APPROVE);
    expect(director).toContain(PERMISSIONS.ANALYTICS_VIEW);
    expect(director).not.toContain(PERMISSIONS.USER_MANAGE);
    expect(director).not.toContain(PERMISSIONS.ROLE_MANAGE);
    expect(director).not.toContain(PERMISSIONS.SYSTEM_MANAGE);
  });

  it('pham vi mac dinh: Quan tri vien/Giam doc toan DN, Truong phong theo phong, Nhan vien ca nhan', () => {
    expect(DEFAULT_ROLE_SCOPE[DefaultRoleName.ORG_ADMIN]).toBe('organization');
    expect(DEFAULT_ROLE_SCOPE[DefaultRoleName.MANAGER]).toBe('department');
    expect(DEFAULT_ROLE_SCOPE[DefaultRoleName.EMPLOYEE]).toBe('self');
  });
});

describe('normalizeVietnamesePhone', () => {
  it('chuan hoa di dong/co dinh, +84 -> 0', () => {
    expect(normalizeVietnamesePhone('0912 345 678')).toBe('0912345678');
    expect(normalizeVietnamesePhone('+84 912.345.678')).toBe('0912345678');
    expect(normalizeVietnamesePhone('84912345678')).toBe('0912345678');
    expect(normalizeVietnamesePhone('0283 812 3456')).toBe('02838123456');
    expect(normalizeVietnamesePhone('(028) 3812-3456')).toBe('02838123456');
  });

  it('tu choi dau so sai/thieu/thua chu so', () => {
    expect(normalizeVietnamesePhone('0112345678')).toBeNull();
    expect(normalizeVietnamesePhone('091234567')).toBeNull();
    expect(normalizeVietnamesePhone('09123456789')).toBeNull();
    expect(normalizeVietnamesePhone('abc')).toBeNull();
  });
});
