// 25/07/2026: bo sung import de test createJwtAuthMiddleware (truoc day file nay chi test 2 ham
// thuan extractBearerToken/isPublicRoute) - xem nhom test moi o cuoi file.
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import type { JwtAccessPayload } from '@app/common-dto';
import type { RevokedUsersService } from '@app/common-guard';
import type { RateLimitStore } from '../rate-limit/rate-limit.store';
import { createJwtAuthMiddleware, extractBearerToken, isPublicRoute } from './jwt-auth.middleware';

/**
 * Unit test cho logic thuan cua middleware xac thuc JWT tren Gateway - Technical_Spec.md muc 6.
 */
describe('isPublicRoute', () => {
  it.each([
    '/api/v1/auth/register-organization',
    '/api/v1/auth/login',
    '/api/v1/auth/refresh',
    // 22/07/2026 (review toan du an): logout dung refresh token (cookie httpOnly) lam credential
    // that su, khong phai access token - nguoi dung rat co the muon dang xuat dung luc access
    // token (15 phut) da het han. Gateway phai cho request nay qua ma khong doi Authorization
    // header hop le, giong het refresh - xem packages/common-dto/src/constants/public-routes.ts.
    '/api/v1/auth/logout',
    // 24/10/2026: nguoi quen mat khau chua dang nhap - xem public-routes.ts.
    '/api/v1/auth/forgot-password',
    '/api/v1/auth/reset-password',
    '/api/v1/health',
  ])('coi %s la route cong khai', (path) => {
    expect(isPublicRoute(path)).toBe(true);
  });

  it('khop CHINH XAC, khong khop tien to', () => {
    expect(isPublicRoute('/api/v1/auth/login/extra')).toBe(false);
  });

  it('coi cac route con lai la can xac thuc', () => {
    expect(isPublicRoute('/api/v1/users')).toBe(false);
  });
});

describe('extractBearerToken', () => {
  it('tra ve token khi header dung dinh dang "Bearer <token>"', () => {
    expect(extractBearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
  });

  it('khong phan biet hoa/thuong tu khoa "bearer"', () => {
    expect(extractBearerToken('bearer abc.def.ghi')).toBe('abc.def.ghi');
  });

  it('tra ve null khi thieu header', () => {
    expect(extractBearerToken(undefined)).toBeNull();
  });

  it('tra ve null khi sai scheme', () => {
    expect(extractBearerToken('Basic abc123')).toBeNull();
  });

  it('tra ve null khi khong co token sau scheme', () => {
    expect(extractBearerToken('Bearer')).toBeNull();
  });
});

// 25/07/2026: bo sung nhom test cho createJwtAuthMiddleware - phat hien qua code review toan du
// an: nhanh xu ly SAU KHI verify JWT thanh cong (kiem tra blacklist + goi next()) truoc
// day nam trong mot promise chain long nhung KHONG duoc return ra ngoai, nen bi "roi" khoi
// .catch() ngoai cung. Neu sendErrorResponse()/next() nem loi DONG BO trong nhanh do, loi tro
// thanh "unhandled promise rejection" - mac dinh Node.js (tu ban 15) la LAM SAP TOAN BO TIEN
// TRINH cho MOI nguoi dung dang ket noi chi vi MOT request loi. Nhom test cuoi cung ("KHONG tao
// unhandled promise rejection...") mo phong dung tinh huong nay va chung minh loi duoc middleware
// bat lai (tra 500 dung ErrorResponseDto) thay vi thoat ra ngoai.
describe('createJwtAuthMiddleware', () => {
  const PAYLOAD: JwtAccessPayload = {
    sub: 'user-1',
    organizationId: 'org-1',
    // 28/07/2026: bo sung departmentId - truong bat buoc tu JwtAccessPayload sau nang cap ACL/KPI
    // theo phong ban (xem auth-context.interface.ts), thieu truong nay lam tsc --noEmit that bai.
    departmentId: null,
    // 08/12/2026: pham vi du lieu gan vao vai tro - truong bat buoc moi cua JwtAccessPayload.
    dataScope: 'self',
    departmentIds: [],
    // 16/09/2026: bo sung isSuperAdmin - truong bat buoc tu JwtAccessPayload sau tinh nang moi
    // "Super Admin" (xem auth-context.interface.ts), thieu truong nay lam tsc --noEmit that bai.
    isSuperAdmin: false,
    email: 'user@example.com',
    roles: ['member'],
    permissions: [],
  };

  function createReq(overrides: Partial<Request> = {}): Request {
    return {
      path: '/api/v1/users',
      originalUrl: '/api/v1/users',
      headers: { authorization: 'Bearer valid.token' },
      socket: { remoteAddress: '1.2.3.4' },
      ...overrides,
    } as unknown as Request;
  }

  function createRes(): Response {
    const res = { headersSent: false } as unknown as Response;
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
  }

  // 25/08/2026: jwt-auth tu goi checkRateLimit() TRUOC khi tra 401 (thieu/sai token), nen configService
  // phai tra ve gia tri hop le cho 'rateLimit.*' (khong phai chuoi co dinh 'test-secret').
  // 10/12/2026: bo Redis - danh sach thu hoi la RevokedUsersService (tra Set trong bo nho), bo dem
  // rate-limit la RateLimitStore trong bo nho.
  function createDeps(options: { blacklisted?: boolean; verifyError?: boolean; rateLimitCount?: number } = {}) {
    const jwtService = {
      verifyAsync: options.verifyError
        ? jest.fn().mockRejectedValue(new Error('token het han'))
        : jest.fn().mockResolvedValue(PAYLOAD),
    } as unknown as JwtService;
    const configService = {
      get: jest.fn((key: string) => (key === 'jwt.accessSecret' ? 'test-secret' : undefined)),
    } as unknown as ConfigService;
    const revokedUsers = {
      isRevoked: jest.fn().mockReturnValue(options.blacklisted ?? false),
    } as unknown as RevokedUsersService;
    const rateLimitStore = {
      hit: jest.fn().mockReturnValue(options.rateLimitCount ?? 1),
    } as unknown as RateLimitStore;
    return { jwtService, configService, revokedUsers, rateLimitStore };
  }

  it('gan req.user va goi next() khi token hop le va tai khoan khong bi blacklist', async () => {
    const { jwtService, configService, revokedUsers, rateLimitStore } = createDeps();
    const middleware = createJwtAuthMiddleware(jwtService, configService, revokedUsers, rateLimitStore);
    const req = createReq();
    const res = createRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect((req as unknown as { user?: JwtAccessPayload }).user).toEqual(PAYLOAD);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('tra ve 401 khi thieu token', async () => {
    const { jwtService, configService, revokedUsers, rateLimitStore } = createDeps();
    const middleware = createJwtAuthMiddleware(jwtService, configService, revokedUsers, rateLimitStore);
    const req = createReq({ headers: {} });
    const res = createRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('tra ve 401 khi token khong hop le/het han', async () => {
    const { jwtService, configService, revokedUsers, rateLimitStore } = createDeps({ verifyError: true });
    const middleware = createJwtAuthMiddleware(jwtService, configService, revokedUsers, rateLimitStore);
    const req = createReq();
    const res = createRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  // 25/08/2026: fix code review HIGH-adjacent (phat hien qua dot ra soat bao mat) - truoc ban sua
  // nay, request thieu/sai token TRA VE 401 NGAY (khong goi next()), nen KHONG BAO GIO toi duoc
  // rate-limit middleware dang ky SAU no trong pipeline - hoan toan khong bi dem/chan du flood toc
  // do bat ky. 2 test duoi day xac nhan jwt-auth gio tu kiem tra rate-limit IP-only truoc khi tra
  // 401, va tra 429 thay vi 401 khi da vuot nguong.
  it('tra ve 429 (khong phai 401) khi thieu token VA da vuot rate-limit IP', async () => {
    const { jwtService, configService, revokedUsers, rateLimitStore } = createDeps({ rateLimitCount: 101 });
    const middleware = createJwtAuthMiddleware(jwtService, configService, revokedUsers, rateLimitStore);
    const req = createReq({ headers: {} });
    const res = createRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
  });

  it('tra ve 429 (khong phai 401) khi token khong hop le VA da vuot rate-limit IP', async () => {
    const { jwtService, configService, revokedUsers, rateLimitStore } = createDeps({ verifyError: true, rateLimitCount: 101 });
    const middleware = createJwtAuthMiddleware(jwtService, configService, revokedUsers, rateLimitStore);
    const req = createReq();
    const res = createRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
  });

  it('tra ve 401 khi tai khoan da bi blacklist', async () => {
    const { jwtService, configService, revokedUsers, rateLimitStore } = createDeps({ blacklisted: true });
    const middleware = createJwtAuthMiddleware(jwtService, configService, revokedUsers, rateLimitStore);
    const req = createReq();
    const res = createRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  // 26/08/2026: fix loi MAJOR (ra soat bao mat) - nhanh "tai khoan bi blacklist" truoc day tra 401
  // THANG, KHONG qua checkRateLimit() nhu 2 nhanh 401 con lai (thieu token/token khong hop le, xem
  // 2 test 429 o tren) - ke tan cong biet 1 sub da bi blacklist co the flood token do ma khong bao
  // gio bi 429. Test nay xac nhan nhanh blacklist gio DUNG chung checkRateLimit(), tra 429 thay vi
  // 401 khi da vuot nguong - mirror chinh xac 2 test 429 o tren.
  it('tra ve 429 (khong phai 401) khi tai khoan bi blacklist VA da vuot rate-limit', async () => {
    const { jwtService, configService, revokedUsers, rateLimitStore } = createDeps({
      blacklisted: true,
      rateLimitCount: 101,
    });
    const middleware = createJwtAuthMiddleware(jwtService, configService, revokedUsers, rateLimitStore);
    const req = createReq();
    const res = createRes();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
  });

  it('KHONG tao unhandled promise rejection khi next() nem loi DONG BO sau khi xac thuc thanh cong, ma tra ve 500 qua duong dan loi chuan', async () => {
    const { jwtService, configService, revokedUsers, rateLimitStore } = createDeps();
    const middleware = createJwtAuthMiddleware(jwtService, configService, revokedUsers, rateLimitStore);
    const req = createReq();
    const res = createRes();
    const next = jest.fn(() => {
      throw new Error('loi dong bo tu middleware/proxy phia sau (mo phong)');
    });

    const unhandledRejectionSpy = jest.fn();
    process.on('unhandledRejection', unhandledRejectionSpy);

    try {
      await middleware(req, res, next);
      // Cho vong lap su kien them 1 tick de "unhandledRejection" (neu co) kip phat sinh truoc
      // khi kiem tra - day chinh la dieu kien tai hien bug goc (promise "roi" khoi try/catch).
      await new Promise((resolve) => setImmediate(resolve));

      expect(unhandledRejectionSpy).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandledRejectionSpy);
    }
  });
});
