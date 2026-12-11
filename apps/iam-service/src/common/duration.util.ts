// 10/12/2026: tach tu auth/auth.service.ts de revocation/ dung ma khong tao vong import voi AuthService.

/** Quy doi chuoi thoi han kieu "15m"/"7d" sang milliseconds. */
export function parseDurationMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = parseInt(match[1], 10);
  const unit = match[2];
  const unitMs: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return value * unitMs[unit];
}
