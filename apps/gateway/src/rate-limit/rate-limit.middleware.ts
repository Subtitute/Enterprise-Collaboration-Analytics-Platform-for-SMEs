import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ERROR_CODES, type JwtAccessPayload } from '@app/common-dto';
import { sendErrorResponse } from '../common/send-error-response';
import { RateLimitStore } from './rate-limit.store';
import {
  buildRateLimitKey,
  evaluateRateLimit,
  getClientIp,
  type RateLimitDecision,
  type RateLimitIdentity,
} from './rate-limit.util';

type RequestWithUser = Request & { user?: JwtAccessPayload };

// 10/12/2026: bo Redis - bo dem nam trong bo nho cua Gateway (rate-limit.store.ts), dong bo va khong the
// "treo", nen bo luon timeout/fail-open truoc day danh cho ioredis.

/**
 * 25/08/2026: fix ra soat bao mat - tach logic kiem tra rate-limit (INCR/EXPIRE + danh gia
 * nguong) ra khoi middleware Express de jwt-auth.middleware.ts co the goi TRUC TIEP truoc khi tra
 * 401 (thieu/sai token). Phat hien qua ra soat: jwt-auth chay TRUOC rate-limit trong pipeline (xem
 * setup-gateway.ts), va middleware nay tra 401 NGAY (khong goi next()) khi thieu/sai token - nghia
 * la request thieu/sai token KHONG BAO GIO toi duoc rate-limit middleware o duoi, hoan toan khong
 * bi dem/chan boi bat ky gioi han nao. Ke tan cong co the flood 1 route bat ky voi token rong/gia
 * o toc do tuy y ma khong bao gio bi 429 - vo hieu hoa lop bao ve chinh cua Gateway cho da so
 * traffic doc hai thuc te (quet/flood), doc lap voi van de gia mao X-Real-IP.
 */
export function checkRateLimit(
  store: RateLimitStore,
  configService: ConfigService,
  ip: string,
  identity?: RateLimitIdentity,
): RateLimitDecision {
  // 24/10/2026: 2 nguong rieng - theo NGUOI DUNG (da xac thuc) va theo IP (chua xac thuc), xem
  // buildRateLimitKey(). Nguong theo IP giu nguyen 100 nhu truoc de khong noi long chan brute-force.
  const max = identity
    ? (configService.get<number>('rateLimit.max') ?? 300)
    : (configService.get<number>('rateLimit.anonymousMax') ?? 100);
  const windowSeconds = configService.get<number>('rateLimit.windowSeconds') ?? 60;
  const key = buildRateLimitKey(ip, identity);
  return evaluateRateLimit(store.hit(key, windowSeconds), max);
}

/**
 * Rate limiting co ban theo IP (+ organizationId khi da biet) dung bo dem fixed-window
 * trong bo nho (10/12/2026, truoc day tren Redis) - Technical_Spec.md muc 8.
 *
 * Dang ky SAU middleware xac thuc JWT (xem setup-gateway.ts, dieu chinh 21/07/2026) de
 * req.user (neu co) da duoc gan truoc khi khoa rate-limit duoc xay, cho phep phan
 * organizationId trong buildRateLimitKey thuc su kich hoat voi request da xac thuc.
 * Voi route cong khai (vd /api/v1/auth/login) - middleware xac thuc JWT bo qua hoan toan nen
 * KHONG gan req.user - rate-limit o day tu dong roi ve IP-only nhu thiet ke von co: van du
 * de chan brute-force dang nhap theo IP truoc khi nguoi dung co JWT hop le.
 *
 * Request thieu/sai token (khong toi duoc day - xem checkRateLimit() o tren) duoc
 * jwt-auth.middleware.ts tu kiem tra IP-only TRUOC khi tra 401.
 */
export function createRateLimitMiddleware(
  store: RateLimitStore,
  configService: ConfigService,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = getClientIp(req);
    const user = (req as RequestWithUser).user;
    const identity = user ? { organizationId: user.organizationId, userId: user.sub } : undefined;

    const decision = checkRateLimit(store, configService, ip, identity);
    if (!decision.allowed) {
      sendErrorResponse(
        res,
        429,
        'TooManyRequestsException',
        'Ban da gui qua nhieu yeu cau, vui long thu lai sau it phut',
        req.originalUrl,
        ERROR_CODES.GATEWAY_RATE_LIMITED,
        req,
      );
      return;
    }
    next();
  };
}
