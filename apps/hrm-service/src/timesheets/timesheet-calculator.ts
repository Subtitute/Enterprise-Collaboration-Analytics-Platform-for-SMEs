import { LeaveType, TIMESHEET_SYMBOL_VALUE, TimesheetSymbol } from '@app/common-dto';
import { CalendarBook, WorkScheduleRules, addDays, computeHoursPerDay, hhmmToMinutes, hoursOfRule } from '../work-calendar/work-calendar.util';
import { leaveHalvesOn } from '../leave-requests/leave-days.util';

/**
 * 04/11/2026: phan thuan cua bang cong - khong dung toi DB, ket qua chi phu thuoc dau vao (ke ca `today`,
 * `now`) va khong phu thuoc mui gio may chu. Ket qua la JSON thuan (thoi diem dang chuoi ISO) nen luu thang
 * vao snapshot luc khoa ky va doc lai duoc nguyen ven.
 */
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
/** Ca tu ngan nay tro len moi tru gio nghi giua ca. */
const BREAK_FROM_HOURS = 5;

const LEAVE_SYMBOL: Record<LeaveType, TimesheetSymbol> = {
  [LeaveType.ANNUAL]: TimesheetSymbol.P,
  [LeaveType.SICK]: TimesheetSymbol.OM,
  [LeaveType.UNPAID]: TimesheetSymbol.KL,
};

export const TIMESHEET_EXCEPTION_TYPES = ['LATE', 'EARLY_LEAVE', 'ABSENT', 'MISSING_CHECKOUT', 'NOT_CHECKED_IN', 'OT_NO_ATTENDANCE'] as const;
export type TimesheetExceptionType = (typeof TIMESHEET_EXCEPTION_TYPES)[number];

export interface TimesheetUser {
  userId: string;
  departmentId: string | null;
  joinedAt: string | null;
  /** 10/12/2026: ngay lam viec cuoi (don nghi viec da duyet); sau ngay nay khong tinh cong, khong tinh vang. */
  leftAt?: string | null;
}

export interface ComputeMonthInput {
  /** 'YYYY-MM'. */
  month: string;
  /** Hom nay theo GMT+7, 'YYYY-MM-DD'. */
  today: string;
  now: Date;
  /** Phai nap phu tron thang dang tinh. */
  book: CalendarBook;
  /** 11/12/2026: lich rieng tung nguoi (lich duoc gan + bang xep ca); thieu thi dung `book`. */
  bookFor?: (userId: string) => CalendarBook;
  users: TimesheetUser[];
  attendances: Array<{ userId: string; workDate: string; checkInAt: Date | string; checkOutAt?: Date | string | null }>;
  /** Chi don da duyet. 10/12/2026: kem co nghi nua ngay (xem leave-days.util.ts). */
  leaves: Array<{ userId: string; startDate: string; endDate: string; leaveType: LeaveType; startAfternoon?: boolean | null; endMorning?: boolean | null }>;
  /** Chi lam them da duyet. */
  overtimes: Array<{ userId: string; workDate: string; otStart: string; otEnd: string; estimatedHours: number }>;
  entries: Array<{ userId: string; workDate: string; symbol: TimesheetSymbol; note: string }>;
}

export interface TimesheetDay {
  date: string;
  symbol: TimesheetSymbol | null;
  workValue: number;
  isWorkingDay: boolean;
  holidayName: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  workedHours: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  otHours: number;
  isManual: boolean;
  note: string | null;
  /**
   * 10/12/2026: ngay chia doi (nghi nua ngay): ky hieu tung buoi, `symbol` khi do la null va `workValue` la trung
   * binh 2 buoi. null = ca ngay 1 ky hieu nhu truoc.
   */
  halves: { morning: TimesheetSymbol | null; afternoon: TimesheetSymbol | null } | null;
  /** 11/12/2026: ca duoc xep trong ngay (ky hieu, ten), null = theo lich lam viec. */
  shift: { code: string; name: string } | null;
}

export interface TimesheetRow extends TimesheetUser {
  actualDays: number;
  offDayWorkDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  paidHolidayDays: number;
  absentDays: number;
  paidDays: number;
  expectedDays: number;
  totalActualHours: number;
  totalExpectedHours: number;
  lateCount: number;
  earlyLeaveCount: number;
  missingCheckOutCount: number;
  otHours: number;
  approvedOtHours: number;
  hasManual: boolean;
  /** 11/12/2026: cong chuan ca thang theo lich/ca rieng cua nguoi nay (dung tinh luong). */
  standardDays: number;
  isNewMember: boolean;
  status: 'sufficient' | 'insufficient' | 'notJoined';
}

export interface TimesheetException {
  type: TimesheetExceptionType;
  userId: string;
  workDate: string;
  minutes?: number;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  otHours?: number;
}

export interface TimesheetUserMonth {
  row: TimesheetRow;
  days: TimesheetDay[];
  exceptions: TimesheetException[];
}

export interface TimesheetMonthResult {
  month: string;
  schedule: WorkScheduleRules & { hoursPerDay: number };
  /** So ngay lam viec cua ca thang, ke ca le roi vao ngay lam. */
  standardDays: number;
  users: TimesheetUserMonth[];
}

/** 'YYYY-MM' hop le, nam trong khoang hop ly - nam lech hon nhieu lam sai phep tinh Date.UTC. */
export function isValidMonth(month: unknown): month is string {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return false;
  const year = Number(month.slice(0, 4));
  return year >= 2000 && year <= 2100;
}

/** 'YYYY-MM-DD' la ngay co that. */
export function isValidDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function monthRange(month: string): { start: string; end: string } {
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(lastDay).padStart(2, '0')}` };
}

const round1 = (value: number): number => Math.round(value * 10) / 10;
const pairKey = (userId: string, date: string): string => `${userId}|${date}`;
const toMs = (value: Date | string): number => new Date(value).getTime();
/** Thoi diem 00:00 GMT+7 cua 1 ngay - moi so sanh gio deu neo vao day, khong doc gio theo may chu. */
const dayStartMs = (date: string): number => Date.parse(`${date}T00:00:00+07:00`);
const minuteOfDay = (ms: number, date: string): number => Math.floor((ms - dayStartMs(date)) / MINUTE_MS);

function workedHoursOf(checkIn: number | null, checkOut: number | null, breakMinutes: number): number {
  if (checkIn === null || checkOut === null || checkOut <= checkIn) return 0;
  const hours = (checkOut - checkIn) / HOUR_MS;
  return hours >= BREAK_FROM_HOURS ? Math.max(0, hours - breakMinutes / 60) : hours;
}

/** Phan giao giua cac khung lam them da duyet va khoang vao-ra; khung chong nhau chi tinh 1 lan. */
function overtimeHoursOf(overtimes: ComputeMonthInput['overtimes'], date: string, checkIn: number | null, checkOut: number | null): number {
  if (checkIn === null || checkOut === null) return 0;
  const start = dayStartMs(date);
  const windows = overtimes
    .map((ot) => [start + hhmmToMinutes(ot.otStart) * MINUTE_MS, start + hhmmToMinutes(ot.otEnd) * MINUTE_MS])
    .sort((a, b) => a[0] - b[0]);
  let covered = 0;
  let cursor = checkIn;
  for (const [windowStart, windowEnd] of windows) {
    const from = Math.max(windowStart, cursor);
    const to = Math.min(windowEnd, checkOut);
    if (to > from) covered += to - from;
    cursor = Math.max(cursor, windowEnd);
  }
  return covered / HOUR_MS;
}

/** Quy tac 2-6 cua thiet ke, theo dung thu tu; quy tac 1 (truoc ngay vao lam) va 7 (sua tay) xu ly o noi goi. */
function resolveAutoSymbol(book: CalendarBook, today: string, date: string, hasAttendance: boolean, hasCheckOut: boolean, leaveType?: LeaveType): TimesheetSymbol | null {
  if (book.holidayOf(date) && book.isScheduledWorkday(date)) return TimesheetSymbol.L;
  if (!book.isWorkingDay(date)) return hasAttendance ? TimesheetSymbol.LN : null;
  if (hasAttendance) return !hasCheckOut && date < today ? TimesheetSymbol.Q : TimesheetSymbol.X;
  if (leaveType) return LEAVE_SYMBOL[leaveType];
  return date < today ? TimesheetSymbol.V : null;
}

export function computeMonth(input: ComputeMonthInput): TimesheetMonthResult {
  const { month, today, now, book } = input;
  const { start, end } = monthRange(month);
  const dates: string[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) dates.push(date);

  const attendanceByKey = new Map(input.attendances.map((attendance) => [pairKey(attendance.userId, attendance.workDate), attendance]));
  const entryByKey = new Map(input.entries.map((entry) => [pairKey(entry.userId, entry.workDate), entry]));
  const overtimesByKey = new Map<string, ComputeMonthInput['overtimes']>();
  for (const overtime of input.overtimes) {
    const key = pairKey(overtime.userId, overtime.workDate);
    overtimesByKey.set(key, [...(overtimesByKey.get(key) ?? []), overtime]);
  }
  // Don vat qua thang chi lay phan trong thang dang tinh. 10/12/2026: ghi theo tung buoi (nghi nua ngay); buoi da co
  // don truoc thi giu don truoc.
  const leaveByKey = new Map<string, { morning?: LeaveType; afternoon?: LeaveType }>();
  for (const leave of input.leaves) {
    const first = leave.startDate < start ? start : leave.startDate;
    const last = leave.endDate > end ? end : leave.endDate;
    for (let date = first; date <= last; date = addDays(date, 1)) {
      const key = pairKey(leave.userId, date);
      const parts = leaveByKey.get(key) ?? {};
      const halves = leaveHalvesOn(leave, date);
      if (halves.morning && !parts.morning) parts.morning = leave.leaveType;
      if (halves.afternoon && !parts.afternoon) parts.afternoon = leave.leaveType;
      leaveByKey.set(key, parts);
    }
  }

  const { workStart, workEnd, lateGraceMinutes: defaultLateGrace, earlyLeaveGraceMinutes: defaultEarlyGrace, breakMinutes: defaultBreak, workingWeekdays } = book.schedule;
  const hoursPerDay = computeHoursPerDay(book.schedule);
  const todayMinute = minuteOfDay(now.getTime(), today);

  const users = input.users.map((user): TimesheetUserMonth => {
    const { userId, joinedAt } = user;
    // 11/12/2026: lich rieng cua nguoi nay (lich duoc gan + bang xep ca).
    const userBook = input.bookFor?.(userId) ?? book;
    const days: TimesheetDay[] = [];
    const exceptions: TimesheetException[] = [];
    const row: TimesheetRow = {
      ...user,
      actualDays: 0,
      offDayWorkDays: 0,
      paidLeaveDays: 0,
      unpaidLeaveDays: 0,
      paidHolidayDays: 0,
      absentDays: 0,
      paidDays: 0,
      expectedDays: 0,
      totalActualHours: 0,
      totalExpectedHours: 0,
      lateCount: 0,
      earlyLeaveCount: 0,
      missingCheckOutCount: 0,
      otHours: 0,
      approvedOtHours: 0,
      hasManual: false,
      standardDays: dates.filter((date) => userBook.isScheduledWorkday(date)).length,
      isNewMember: !!joinedAt && joinedAt > start && joinedAt <= end,
      status: 'insufficient',
    };
    let workedTotal = 0;
    let expectedHours = 0;
    let otTotal = 0;
    let approvedOtTotal = 0;

    for (const date of dates) {
      const day: TimesheetDay = {
        date,
        symbol: null,
        workValue: 0,
        isWorkingDay: userBook.isWorkingDay(date),
        holidayName: userBook.holidayOf(date)?.title ?? null,
        checkInAt: null,
        checkOutAt: null,
        workedHours: 0,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        otHours: 0,
        isManual: false,
        note: null,
        halves: null,
        shift: null,
      };
      days.push(day);
      // Quy tac 1: truoc ngay vao lam khong co gi, ke ca du lieu con sot.
      if (joinedAt && date < joinedAt) continue;
      // 10/12/2026: tuong tu sau ngay lam viec cuoi - truoc day van bi danh V (vang) toi het thang.
      if (user.leftAt && date > user.leftAt) continue;
      // 11/12/2026: gio chuan cua ngay theo ca duoc xep hoac lich lam viec cua nguoi nay; ca qua nua dem co endMinute > 1440.
      const rule = userBook.ruleOf(date);
      const { startMinute: workStartMinute, endMinute: workEndMinute, lateGraceMinutes, earlyLeaveGraceMinutes, breakMinutes } = rule;
      const morningEndMinute = workStartMinute + Math.round((workEndMinute - workStartMinute - breakMinutes) / 2);
      const afternoonStartMinute = morningEndMinute + breakMinutes;
      day.shift = rule.shift ? { code: rule.shift.code, name: rule.shift.name } : null;
      if (userBook.isScheduledWorkday(date)) {
        row.expectedDays += 1;
        expectedHours += hoursOfRule(rule);
      }

      const key = pairKey(userId, date);
      const attendance = attendanceByKey.get(key);
      const leaveParts = leaveByKey.get(key);
      // 10/12/2026: nghi ca ngay cung 1 loai thi xu ly nhu truoc; con lai (nua ngay, 2 buoi khac loai) chia doi ngay.
      const leaveType = leaveParts?.morning && leaveParts.morning === leaveParts.afternoon ? leaveParts.morning : undefined;
      const entry = entryByKey.get(key);
      const overtimes = overtimesByKey.get(key) ?? [];
      const checkIn = attendance ? toMs(attendance.checkInAt) : null;
      const checkOut = attendance?.checkOutAt ? toMs(attendance.checkOutAt) : null;
      const autoSymbol = resolveAutoSymbol(userBook, today, date, checkIn !== null, checkOut !== null, leaveType);

      if (checkIn !== null && (autoSymbol === TimesheetSymbol.X || autoSymbol === TimesheetSymbol.Q)) {
        day.lateMinutes = Math.max(0, minuteOfDay(checkIn, date) - workStartMinute - lateGraceMinutes);
      }
      if (checkOut !== null && autoSymbol === TimesheetSymbol.X) {
        day.earlyLeaveMinutes = Math.max(0, workEndMinute - minuteOfDay(checkOut, date) - earlyLeaveGraceMinutes);
      }
      // Quy tac 7: sua tay thay ky hieu va so cong; so do cham cong van giu, tru khi ky hieu moi khong phai di lam.
      day.symbol = entry ? entry.symbol : autoSymbol;
      day.workValue = day.symbol ? TIMESHEET_SYMBOL_VALUE[day.symbol] : 0;
      if (entry) {
        day.isManual = true;
        day.note = entry.note;
        row.hasManual = true;
        if (entry.symbol !== TimesheetSymbol.X && entry.symbol !== TimesheetSymbol.Q && entry.symbol !== TimesheetSymbol.LN) {
          day.lateMinutes = 0;
          day.earlyLeaveMinutes = 0;
        }
      }
      day.checkInAt = checkIn !== null ? new Date(checkIn).toISOString() : null;
      day.checkOutAt = checkOut !== null ? new Date(checkOut).toISOString() : null;

      // 10/12/2026: ngay chia doi - chi tren ngay lam viec khong phai le, khong sua tay; nghi ca 2 buoi (khac loai) ma
      // co cham cong thi cham cong thang (quy tac chung) nen giu ca ngay.
      const split =
        leaveParts && !leaveType && !entry && userBook.isWorkingDay(date) && !(userBook.holidayOf(date) && userBook.isScheduledWorkday(date)) && !(leaveParts.morning && leaveParts.afternoon && checkIn !== null)
          ? leaveParts
          : null;
      let workSymbol: TimesheetSymbol | null = null;
      if (split) {
        // Ca 2 buoi deu nghi (2 don khac loai) thi khong con buoi nao phai di lam.
        const bothOnLeave = !!(split.morning && split.afternoon);
        workSymbol = bothOnLeave ? null : checkIn !== null ? (checkOut === null && date < today ? TimesheetSymbol.Q : TimesheetSymbol.X) : date < today ? TimesheetSymbol.V : null;
        const morning = split.morning ? LEAVE_SYMBOL[split.morning] : workSymbol;
        const afternoon = split.afternoon ? LEAVE_SYMBOL[split.afternoon] : workSymbol;
        day.symbol = null;
        day.halves = { morning, afternoon };
        day.workValue = ((morning ? TIMESHEET_SYMBOL_VALUE[morning] : 0) + (afternoon ? TIMESHEET_SYMBOL_VALUE[afternoon] : 0)) / 2;
        day.lateMinutes = 0;
        day.earlyLeaveMinutes = 0;
        // Muon/som tinh theo buoi di lam: nghi sang thi vao luc dau buoi chieu, nghi chieu thi ra luc het buoi sang.
        if (checkIn !== null && (workSymbol === TimesheetSymbol.X || workSymbol === TimesheetSymbol.Q) && !(split.morning && split.afternoon)) {
          const expectedIn = split.morning ? afternoonStartMinute : workStartMinute;
          day.lateMinutes = Math.max(0, minuteOfDay(checkIn, date) - expectedIn - lateGraceMinutes);
          if (checkOut !== null && workSymbol === TimesheetSymbol.X) {
            const expectedOut = split.afternoon ? morningEndMinute : workEndMinute;
            day.earlyLeaveMinutes = Math.max(0, expectedOut - minuteOfDay(checkOut, date) - earlyLeaveGraceMinutes);
          }
        }
      }

      const worked = workedHoursOf(checkIn, checkOut, breakMinutes);
      const ot = overtimeHoursOf(overtimes, date, checkIn, checkOut);
      day.workedHours = round1(worked);
      day.otHours = round1(ot);
      workedTotal += worked;
      otTotal += ot;
      approvedOtTotal += overtimes.reduce((sum, overtime) => sum + overtime.estimatedHours, 0);

      row.paidDays += day.workValue;
      // 10/12/2026: dem theo buoi - ngay chia doi moi buoi tinh 0,5.
      const parts: Array<[TimesheetSymbol | null, number]> = day.halves ? [[day.halves.morning, 0.5], [day.halves.afternoon, 0.5]] : [[day.symbol, 1]];
      for (const [symbol, weight] of parts) {
        if (symbol === TimesheetSymbol.X || symbol === TimesheetSymbol.Q) row.actualDays += weight;
        if (symbol === TimesheetSymbol.LN) row.offDayWorkDays += weight;
        if (symbol === TimesheetSymbol.P || symbol === TimesheetSymbol.OM) row.paidLeaveDays += weight;
        if (symbol === TimesheetSymbol.KL) row.unpaidLeaveDays += weight;
        if (symbol === TimesheetSymbol.L) row.paidHolidayDays += weight;
        if (symbol === TimesheetSymbol.V) row.absentDays += weight;
      }
      const dayState = day.halves ? workSymbol : day.symbol;
      if (dayState === TimesheetSymbol.Q) row.missingCheckOutCount += 1;
      if (day.lateMinutes > 0) row.lateCount += 1;
      if (day.earlyLeaveMinutes > 0) row.earlyLeaveCount += 1;

      const times = { checkInAt: day.checkInAt, checkOutAt: day.checkOutAt };
      if (day.lateMinutes > 0) exceptions.push({ type: 'LATE', userId, workDate: date, minutes: day.lateMinutes, ...times });
      if (day.earlyLeaveMinutes > 0) exceptions.push({ type: 'EARLY_LEAVE', userId, workDate: date, minutes: day.earlyLeaveMinutes, ...times });
      if (dayState === TimesheetSymbol.V) exceptions.push({ type: 'ABSENT', userId, workDate: date });
      if (dayState === TimesheetSymbol.Q) exceptions.push({ type: 'MISSING_CHECKOUT', userId, workDate: date, ...times });
      // 10/12/2026: nghi sang thi moc "chua cham cong" la dau buoi chieu; nghi ca 2 buoi thi khong xet.
      const expectedStart = split ? (split.morning && split.afternoon ? null : split.morning ? afternoonStartMinute : workStartMinute) : leaveType ? null : workStartMinute;
      if (date === today && day.isWorkingDay && checkIn === null && expectedStart !== null && !entry && todayMinute > expectedStart + lateGraceMinutes) {
        exceptions.push({ type: 'NOT_CHECKED_IN', userId, workDate: date });
      }
      // Khung lam them chua ket thuc thi chua the coi la thieu cham cong.
      if (overtimes.length > 0 && checkOut === null) {
        const lastEnd = dayStartMs(date) + Math.max(...overtimes.map((overtime) => hhmmToMinutes(overtime.otEnd))) * MINUTE_MS;
        if (now.getTime() >= lastEnd) {
          exceptions.push({ type: 'OT_NO_ATTENDANCE', userId, workDate: date, otHours: round1(overtimes.reduce((sum, overtime) => sum + overtime.estimatedHours, 0)), ...times });
        }
      }
    }

    row.totalActualHours = round1(workedTotal);
    row.totalExpectedHours = round1(expectedHours);
    row.otHours = round1(otTotal);
    row.approvedOtHours = round1(approvedOtTotal);
    if (joinedAt && joinedAt > end) row.status = 'notJoined';
    else row.status = row.paidDays >= row.expectedDays ? 'sufficient' : 'insufficient';
    return { row, days, exceptions };
  });

  return {
    month,
    schedule: { workingWeekdays, workStart, workEnd, lateGraceMinutes: defaultLateGrace, earlyLeaveGraceMinutes: defaultEarlyGrace, breakMinutes: defaultBreak, hoursPerDay },
    standardDays: dates.filter((date) => book.isScheduledWorkday(date)).length,
    users,
  };
}

/** Gom ngoai le cua nhieu nguoi: ngay giam dan, on dinh giua cac trang; `counts` khong phu thuoc bo loc loai. */
export function collectExceptions(users: TimesheetUserMonth[], type?: TimesheetExceptionType): { rows: TimesheetException[]; counts: Record<TimesheetExceptionType, number> } {
  const counts = Object.fromEntries(TIMESHEET_EXCEPTION_TYPES.map((key) => [key, 0])) as Record<TimesheetExceptionType, number>;
  const all = users.flatMap((user) => user.exceptions);
  for (const exception of all) counts[exception.type] += 1;
  const rows = (type ? all.filter((exception) => exception.type === type) : all).sort(
    (a, b) => b.workDate.localeCompare(a.workDate) || a.userId.localeCompare(b.userId) || a.type.localeCompare(b.type),
  );
  return { rows, counts };
}
