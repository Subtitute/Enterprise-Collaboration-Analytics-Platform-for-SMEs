import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { createRateLimitMiddleware } from './rate-limit.middleware';
import { RateLimitStore } from './rate-limit.store';
import * as sendErrorResponseModule from '../common/send-error-response';

jest.mock('../common/send-error-response');

/**
 * 22/08/2026: kiem thu middleware rate-limit cua Gateway.
 * 10/12/2026: bo Redis - bo dem fixed-window nam trong bo nho (RateLimitStore), test dung store that.
 */
describe('createRateLimitMiddleware', () => {
  let store: RateLimitStore;

  beforeEach(() => {
    store = new RateLimitStore();
    jest.clearAllMocks();
  });

  afterEach(() => store.onModuleDestroy());

  function buildReqRes(user?: { sub: string; organizationId: string }) {
    const req = {
      headers: {},
      socket: { remoteAddress: '1.2.3.4' },
      originalUrl: '/api/v1/tasks',
      user,
    } as unknown as Request;
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response;
    const next = jest.fn();
    return { req, res, next };
  }

  // 24/10/2026: tach 2 nguong - rateLimit.max (theo nguoi dung da xac thuc) va rateLimit.anonymousMax (theo IP).
  const CONFIG: Record<string, number> = { 'rateLimit.max': 300, 'rateLimit.anonymousMax': 100, 'rateLimit.windowSeconds': 60 };
  const configService = { get: jest.fn((key: string) => CONFIG[key]) } as unknown as ConfigService;

  it('da xac thuc: dem theo nguoi dung voi nguong rieng (cao hon nguong theo IP)', () => {
    const middleware = createRateLimitMiddleware(store, configService);
    const user = { sub: 'user-1', organizationId: 'org-1' };
    for (let i = 0; i < 150; i += 1) {
      const { req, res, next } = buildReqRes(user);
      middleware(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    }
    expect(store.hit('ratelimit:user:org-1:user-1', 60)).toBe(151);
  });

  it('chua xac thuc: request thu 101 trong cua so vuot nguong theo IP (100) -> 429', () => {
    const middleware = createRateLimitMiddleware(store, configService);
    for (let i = 0; i < 100; i += 1) {
      const { req, res, next } = buildReqRes();
      middleware(req, res, next);
      expect(next).toHaveBeenCalled();
    }
    const { req, res, next } = buildReqRes();
    middleware(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(sendErrorResponseModule.sendErrorResponse).toHaveBeenCalledWith(
      res,
      429,
      'TooManyRequestsException',
      expect.any(String),
      '/api/v1/tasks',
      expect.any(String),
      req,
    );
  });

  it('het cua so thi dem lai tu 1; sweep xoa cua so da het han', () => {
    const t0 = 1_000_000;
    expect(store.hit('k', 60, t0)).toBe(1);
    expect(store.hit('k', 60, t0 + 59_999)).toBe(2);
    expect(store.hit('k', 60, t0 + 120_000)).toBe(1);
    store.sweep(t0 + 1_000_000);
    expect(store.hit('k', 60, t0 + 1_000_001)).toBe(1);
  });
});
