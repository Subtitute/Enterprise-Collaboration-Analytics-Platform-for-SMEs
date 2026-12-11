import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ERROR_CODES } from '@app/common-dto';

// 10/12/2026: ham dung chung cua accounting-service - loi co ma (web dich theo errorCode), khoa so cai, kiem tra ky.

export function notFound(errorCode: string, message: string): NotFoundException {
  return new NotFoundException({ message, errorCode });
}

export function invalid(errorCode: string, message: string, errorParams?: Record<string, string | number>): BadRequestException {
  return new BadRequestException({ message, errorCode, ...(errorParams ? { errorParams } : {}) });
}

export function voucherInvalid(detail: string): BadRequestException {
  return invalid(ERROR_CODES.ACCOUNTING_VOUCHER_INVALID, `Chứng từ không hợp lệ: ${detail}`, { detail });
}

/**
 * Moi thao tac lam thay doi so cai cua 1 to chuc (ghi so, huy, ket chuyen, so du dau) chay noi tiep nhau qua
 * advisory lock trong giao dich - tranh vua khoa so vua ghi chung tu vao cung thang. Quy mo SME nen noi tiep la du.
 */
export async function lockLedger(manager: EntityManager, organizationId: string): Promise<void> {
  await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`accounting-ledger:${organizationId}`]);
}

export const monthOf = (date: string): string => date.slice(0, 7);

export async function assertPeriodOpen(manager: EntityManager, organizationId: string, date: string): Promise<void> {
  const rows: unknown[] = await manager.query(
    `SELECT 1 FROM fiscal_periods WHERE organization_id = $1 AND month = $2 AND status = 'CLOSED'`,
    [organizationId, monthOf(date)],
  );
  if (rows.length > 0) {
    throw new ConflictException({
      message: `Kỳ ${monthOf(date)} đã khoá sổ`,
      errorCode: ERROR_CODES.ACCOUNTING_PERIOD_CLOSED,
      errorParams: { month: monthOf(date) },
    });
  }
}

/** Cap so tiep theo cua (tien to, nam) - UPSERT nguyen tu, goi trong giao dich ghi so. */
export async function nextSequence(manager: EntityManager, organizationId: string, prefix: string, year: number): Promise<number> {
  const rows: Array<{ last_no: number }> = await manager.query(
    `INSERT INTO voucher_sequences (organization_id, prefix, year, last_no) VALUES ($1, $2, $3, 1)
     ON CONFLICT (organization_id, prefix, year) DO UPDATE SET last_no = voucher_sequences.last_no + 1
     RETURNING last_no`,
    [organizationId, prefix, year],
  );
  return Number(rows[0].last_no);
}

/** Hom nay theo gio Viet Nam (GMT+7), dang YYYY-MM-DD. */
export function todayVn(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}
