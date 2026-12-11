import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InternalAuthGuard, INTERNAL_SHARED_SECRET_HEADER } from './internal-auth.guard';

/**
 * Unit test cho InternalAuthGuard - Technical_Spec.md muc 6 (bo sung 21/07/2026):
 * moi service phia sau Gateway phai kiem tra header `x-internal-secret` khop voi
 * INTERNAL_SHARED_SECRET truoc khi tin cac header context (x-org-id/x-user-id/...).
 */
function createContext(headers: Record<string, string>): ExecutionContext {
  const req = { headers };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

function reflectorReturning(isPublic: boolean | undefined): Reflector {
  return { getAllAndOverride: jest.fn().mockReturnValue(isPublic) } as unknown as Reflector;
}

describe('InternalAuthGuard', () => {
  const ORIGINAL_SECRET = process.env.INTERNAL_SHARED_SECRET;

  beforeEach(() => {
    process.env.INTERNAL_SHARED_SECRET = 'test-shared-secret';
  });

  afterEach(() => {
    process.env.INTERNAL_SHARED_SECRET = ORIGINAL_SECRET;
  });

  it('cho phep di qua khi secret dung va co du header context noi bo', () => {
    const guard = new InternalAuthGuard(reflectorReturning(false));
    const ctx = createContext({
      [INTERNAL_SHARED_SECRET_HEADER]: 'test-shared-secret',
      'x-user-id': 'user-1',
      'x-org-id': 'org-1',
    });

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('tu choi (UnauthorizedException) khi thieu header secret', () => {
    const guard = new InternalAuthGuard(reflectorReturning(false));
    const ctx = createContext({
      'x-user-id': 'user-1',
      'x-org-id': 'org-1',
    });

    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('tu choi (UnauthorizedException) khi secret sai', () => {
    const guard = new InternalAuthGuard(reflectorReturning(false));
    const ctx = createContext({
      [INTERNAL_SHARED_SECRET_HEADER]: 'wrong-secret',
      'x-user-id': 'user-1',
      'x-org-id': 'org-1',
    });

    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('tu choi khi secret dung nhung thieu header context (x-org-id/x-user-id)', () => {
    const guard = new InternalAuthGuard(reflectorReturning(false));
    const ctx = createContext({
      [INTERNAL_SHARED_SECRET_HEADER]: 'test-shared-secret',
    });

    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('bo qua toan bo kiem tra (ke ca secret) doi voi route cong khai (@Public)', () => {
    const guard = new InternalAuthGuard(reflectorReturning(true));
    const ctx = createContext({});

    expect(guard.canActivate(ctx)).toBe(true);
  });

  // 16/09/2026: "Super Admin" (tinh nang moi) - header x-is-super-admin duoc doc lai thanh
  // AuthContext.isSuperAdmin (dung boi SuperAdminGuard ben canh guard nay).
  it('gan isSuperAdmin = true khi header x-is-super-admin = "true"', () => {
    const guard = new InternalAuthGuard(reflectorReturning(false));
    const req = {
      headers: {
        [INTERNAL_SHARED_SECRET_HEADER]: 'test-shared-secret',
        'x-user-id': 'user-1',
        'x-org-id': 'org-1',
        'x-is-super-admin': 'true',
      },
    };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    guard.canActivate(ctx);
    expect((req as unknown as { user: { isSuperAdmin: boolean } }).user.isSuperAdmin).toBe(true);
  });

  it('gan isSuperAdmin = false khi thieu header x-is-super-admin (nguoi dung thuong)', () => {
    const guard = new InternalAuthGuard(reflectorReturning(false));
    const req = {
      headers: {
        [INTERNAL_SHARED_SECRET_HEADER]: 'test-shared-secret',
        'x-user-id': 'user-1',
        'x-org-id': 'org-1',
      },
    };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    guard.canActivate(ctx);
    expect((req as unknown as { user: { isSuperAdmin: boolean } }).user.isSuperAdmin).toBe(false);
  });

  // 08/12/2026: pham vi du lieu gan vao vai tro - header x-data-scope/x-department-ids.
  const runWith = (extra: Record<string, string>) => {
    const guard = new InternalAuthGuard(reflectorReturning(false));
    const req = {
      headers: { [INTERNAL_SHARED_SECRET_HEADER]: 'test-shared-secret', 'x-user-id': 'user-1', 'x-org-id': 'org-1', ...extra },
    };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
    guard.canActivate(ctx);
    return (req as unknown as { user: { dataScope: string; departmentIds: string[] } }).user;
  };

  it('doc pham vi + danh sach phong ban trong pham vi', () => {
    const user = runWith({ 'x-data-scope': 'department', 'x-department-ids': 'd1, d2' });
    expect(user.dataScope).toBe('department');
    expect(user.departmentIds).toEqual(['d1', 'd2']);
  });

  it('thieu header hoac gia tri la -> self, khong co phong ban', () => {
    expect(runWith({}).dataScope).toBe('self');
    expect(runWith({ 'x-data-scope': 'toan-cong-ty' }).dataScope).toBe('self');
    expect(runWith({}).departmentIds).toEqual([]);
  });

  it('08/12/2026: giai ma ten vai tro Gateway da ma hoa (ten tu tao co dau, co dau phay)', () => {
    const user = runWith({ 'x-roles': `${encodeURIComponent('Kế toán')},${encodeURIComponent('Kho, vận chuyển')},Manager,%E0%A4%A` }) as unknown as { roles: string[] };
    expect(user.roles).toEqual(['Kế toán', 'Kho, vận chuyển', 'Manager', '%E0%A4%A']);
  });

  it('09/12/2026: giai ma email Gateway da ma hoa phan ngoai ASCII va dau %', () => {
    const emailOf = (raw: string) => (runWith({ 'x-user-email': raw }) as unknown as { email: string }).email;
    expect(emailOf('th%E1%BA%A3o@vd.vn')).toBe('thảo@vd.vn');
    expect(emailOf('a%2541@vd.vn')).toBe('a%41@vd.vn');
  });
});

// 22/07/2026: bo sung nhom test cho fix fail-open cua INTERNAL_SHARED_SECRET (xem
// resolveExpectedInternalSecret trong internal-auth.guard.ts) - phat hien qua code review
// toan du an: truoc day thieu bien moi truong nay se am tham fallback ve chuoi da cong khai
// trong ma nguon o MOI environment, ke ca production.
describe('InternalAuthGuard - fail-open fix cho INTERNAL_SHARED_SECRET', () => {
  const ORIGINAL_SECRET = process.env.INTERNAL_SHARED_SECRET;
  const ORIGINAL_NODE_ENV = process.env.NODE_ENV;

  afterEach(() => {
    process.env.INTERNAL_SHARED_SECRET = ORIGINAL_SECRET;
    process.env.NODE_ENV = ORIGINAL_NODE_ENV;
  });

  it('nem loi luc khoi tao Guard khi NODE_ENV=production ma thieu INTERNAL_SHARED_SECRET', () => {
    delete process.env.INTERNAL_SHARED_SECRET;
    process.env.NODE_ENV = 'production';

    expect(() => new InternalAuthGuard(reflectorReturning(false))).toThrow(
      /INTERNAL_SHARED_SECRET/,
    );
  });

  it('khong nem loi ngoai production khi thieu INTERNAL_SHARED_SECRET (van fallback dev-only)', () => {
    delete process.env.INTERNAL_SHARED_SECRET;
    process.env.NODE_ENV = 'development';

    expect(() => new InternalAuthGuard(reflectorReturning(false))).not.toThrow();
  });
});
