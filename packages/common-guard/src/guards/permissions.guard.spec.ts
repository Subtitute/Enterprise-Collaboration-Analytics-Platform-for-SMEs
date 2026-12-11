import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PERMISSIONS_KEY, RequirePermissions } from '../decorators/permissions.decorator';
import { IS_PUBLIC_KEY, Public } from '../decorators/public.decorator';
import { IS_SUPER_ADMIN_ONLY_KEY, RequireSuperAdmin } from '../decorators/super-admin.decorator';
import { PermissionsGuard } from './permissions.guard';

// 11/12/2026: kiem thu PermissionsGuard va cac decorator dung chung (theo mau super-admin.guard.spec.ts).

function createContext(user?: { permissions: string[] }): ExecutionContext {
  const req = { user };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

const reflectorReturning = (required: string[] | undefined) => ({ getAllAndOverride: jest.fn().mockReturnValue(required) }) as unknown as Reflector;

describe('PermissionsGuard', () => {
  it('route khong yeu cau quyen thi cho qua', () => {
    expect(new PermissionsGuard(reflectorReturning(undefined)).canActivate(createContext())).toBe(true);
    expect(new PermissionsGuard(reflectorReturning([])).canActivate(createContext())).toBe(true);
  });

  it('du moi quyen yeu cau thi cho qua', () => {
    const guard = new PermissionsGuard(reflectorReturning(['crm:view', 'crm:edit']));
    expect(guard.canActivate(createContext({ permissions: ['crm:view', 'crm:edit', 'hrm:view'] }))).toBe(true);
  });

  it('thieu quyen hoac chua xac thuc thi tu choi', () => {
    const guard = new PermissionsGuard(reflectorReturning(['crm:edit']));
    expect(() => guard.canActivate(createContext({ permissions: ['crm:view'] }))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(createContext())).toThrow(ForbiddenException);
  });
});

describe('decorator', () => {
  it('gan metadata quyen, public, super admin', () => {
    class Target {
      @RequirePermissions('crm:view' as never)
      @Public()
      @RequireSuperAdmin()
      handler(): void {
        return undefined;
      }
    }
    const handler = Object.getOwnPropertyDescriptor(Target.prototype, 'handler')?.value;
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual(['crm:view']);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
    expect(Reflect.getMetadata(IS_SUPER_ADMIN_ONLY_KEY, handler)).toBe(true);
  });

  it('CurrentUser tra ve ca AuthContext hoac mot truong', () => {
    class Target {
      handler(@CurrentUser() _user: unknown, @CurrentUser('userId') _id: unknown): void {
        return undefined;
      }
    }
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, Target, 'handler') as Record<string, { index: number; data: unknown; factory: (data: unknown, ctx: ExecutionContext) => unknown }>;
    const ctx = createContext({ permissions: [] });
    (ctx.switchToHttp().getRequest() as { user: Record<string, unknown> }).user.userId = 'u-1';
    const byIndex = Object.values(args).sort((x, y) => x.index - y.index);
    expect(byIndex[0].factory(byIndex[0].data, ctx)).toEqual({ permissions: [], userId: 'u-1' });
    expect(byIndex[1].factory(byIndex[1].data, ctx)).toBe('u-1');
    expect(byIndex[1].factory('userId', createContext())).toBeUndefined();
  });
});
