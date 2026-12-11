// 10/12/2026: nhan dien loi PostgreSQL theo SQLSTATE (thay ma loi Mongo 11000 / ValidationError / CastError).
// QueryFailedError cua TypeORM chep cac thuoc tinh cua loi driver pg (gom `code`) len chinh no.

function sqlState(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/** Vi pham rang buoc unique. */
export function isUniqueViolation(err: unknown): boolean {
  return sqlState(err) === '23505';
}

/**
 * Loi DU LIEU khong the phuc hoi bang retry: sai dinh dang (vd userId khong phai uuid), thieu truong bat buoc,
 * chuoi qua dai, vi pham check.
 */
export function isPermanentDataError(err: unknown): boolean {
  return ['22P02', '23502', '22001', '23514'].includes(sqlState(err) ?? '');
}
