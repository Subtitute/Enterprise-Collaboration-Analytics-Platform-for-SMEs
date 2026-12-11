import { CalendarBook, countWorkingDays } from '../work-calendar/work-calendar.util';

/**
 * 10/12/2026: nghi nua ngay. Mot don la 1 khoang ngay kem 2 co:
 * - `startAfternoon`: ngay dau chi nghi buoi chieu (sang van di lam);
 * - `endMorning`: ngay cuoi chi nghi buoi sang (chieu di lam lai).
 * Don 1 ngay: chi startAfternoon = nghi chieu, chi endMorning = nghi sang, ca 2 = 0 ngay (khong hop le).
 */
export interface LeaveSpan {
  startDate: string;
  endDate: string;
  startAfternoon?: boolean | null;
  endMorning?: boolean | null;
}

/** So ngay nghi (buoc 0,5) trong phan giao voi [from, to]; chi tru nua ngay khi ngay do la ngay lam viec. */
export function countLeaveDays(book: Pick<CalendarBook, 'isWorkingDay'>, span: LeaveSpan, from = span.startDate, to = span.endDate): number {
  const first = span.startDate < from ? from : span.startDate;
  const last = span.endDate > to ? to : span.endDate;
  if (first > last) return 0;
  let days = countWorkingDays(book, first, last);
  if (span.startAfternoon && span.startDate >= first && book.isWorkingDay(span.startDate)) days -= 0.5;
  if (span.endMorning && span.endDate <= last && book.isWorkingDay(span.endDate)) days -= 0.5;
  return Math.max(0, days);
}

export function countLeaveDaysInYear(book: Pick<CalendarBook, 'isWorkingDay'>, span: LeaveSpan, year: number): number {
  return countLeaveDays(book, span, `${year}-01-01`, `${year}-12-31`);
}

/** Moi ngay co 2 nua (sang = so chan, chieu = so le); khoang nua ngay ma don chiem, tinh ca 2 dau. */
function halfSlots(span: LeaveSpan): [number, number] {
  const day = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
  return [day(span.startDate) * 2 + (span.startAfternoon ? 1 : 0), day(span.endDate) * 2 + (span.endMorning ? 0 : 1)];
}

/** Hai don trung nhau khi chiem chung it nhat 1 nua ngay (don nghi sang va don nghi chieu cung ngay khong trung). */
export function leaveSpansOverlap(a: LeaveSpan, b: LeaveSpan): boolean {
  const [a1, a2] = halfSlots(a);
  const [b1, b2] = halfSlots(b);
  return a1 <= b2 && b1 <= a2;
}

/** Buoi nao cua `date` nam trong don. */
export function leaveHalvesOn(span: LeaveSpan, date: string): { morning: boolean; afternoon: boolean } {
  if (date < span.startDate || date > span.endDate) return { morning: false, afternoon: false };
  return { morning: !(date === span.startDate && span.startAfternoon), afternoon: !(date === span.endDate && span.endMorning) };
}
