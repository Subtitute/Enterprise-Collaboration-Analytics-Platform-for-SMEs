import { timingSafeEqual } from 'crypto';
import { DEV_FALLBACK_INTERNAL_SHARED_SECRET } from '@app/common-dto';

// 10/12/2026: dua tu project-task-service (internal-project-memberships.controller.ts) ve day de moi
// endpoint noi bo service-to-service (snapshot thanh vien du an, danh sach tai khoan bi thu hoi) dung chung.

/** So sanh bi mat theo thoi gian hang (khong lo do dai/khop dan tung ky tu qua do tre). */
export function isValidInternalSecret(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Bi mat noi bo mong doi. Production thieu INTERNAL_SHARED_SECRET thi InternalAuthGuard da chan service
 * khoi dong, nen fallback dev o day khong bao gio ap dung o production.
 */
export function expectedInternalSecret(): string {
  return process.env.INTERNAL_SHARED_SECRET || DEV_FALLBACK_INTERNAL_SHARED_SECRET;
}
