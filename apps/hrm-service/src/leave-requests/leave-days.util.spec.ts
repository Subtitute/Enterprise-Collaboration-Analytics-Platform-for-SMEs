import { buildCalendarBook } from '../work-calendar/work-calendar.util';
import { countLeaveDays, countLeaveDaysInYear, leaveHalvesOn, leaveSpansOverlap } from './leave-days.util';

// 10/12/2026: nghi nua ngay - lich T2-T6 (14/12/2026 la thu Hai).
describe('leave-days.util', () => {
  const book = buildCalendarBook(
    { workingWeekdays: [1, 2, 3, 4, 5], workStart: '08:00', workEnd: '17:00', lateGraceMinutes: 0, earlyLeaveGraceMinutes: 0, breakMinutes: 60 },
    [],
    '2026-12-01',
    '2027-01-31',
  );

  it('tu chieu thu Hai den sang thu Tu = 2 ngay', () => {
    expect(countLeaveDays(book, { startDate: '2026-12-14', endDate: '2026-12-16', startAfternoon: true, endMorning: true })).toBe(2);
  });

  it('don 1 ngay: chi sang hoac chi chieu = 0,5; chon ca 2 = 0', () => {
    expect(countLeaveDays(book, { startDate: '2026-12-15', endDate: '2026-12-15', endMorning: true })).toBe(0.5);
    expect(countLeaveDays(book, { startDate: '2026-12-15', endDate: '2026-12-15', startAfternoon: true })).toBe(0.5);
    expect(countLeaveDays(book, { startDate: '2026-12-15', endDate: '2026-12-15', startAfternoon: true, endMorning: true })).toBe(0);
  });

  it('nua ngay roi vao cuoi tuan khong tru them', () => {
    // Bat dau thu Bay (ngay nghi) tu buoi chieu: van la 1 ngay (thu Hai).
    expect(countLeaveDays(book, { startDate: '2026-12-19', endDate: '2026-12-21', startAfternoon: true })).toBe(1);
  });

  it('don vat qua giao thua chia dung tung nam, nua ngay o dau nam nao tinh nam do', () => {
    const span = { startDate: '2026-12-31', endDate: '2027-01-04', startAfternoon: true, endMorning: true };
    expect(countLeaveDaysInYear(book, span, 2026)).toBe(0.5);
    expect(countLeaveDaysInYear(book, span, 2027)).toBe(1.5);
  });

  it('don nghi sang va don nghi chieu cung ngay khong trung; cung buoi thi trung', () => {
    const morning = { startDate: '2026-12-15', endDate: '2026-12-15', endMorning: true };
    const afternoon = { startDate: '2026-12-15', endDate: '2026-12-15', startAfternoon: true };
    expect(leaveSpansOverlap(morning, afternoon)).toBe(false);
    expect(leaveSpansOverlap(morning, { startDate: '2026-12-14', endDate: '2026-12-15' })).toBe(true);
    // Don ket thuc sang 15 va don bat dau chieu 15 noi tiep nhau.
    expect(leaveSpansOverlap({ startDate: '2026-12-14', endDate: '2026-12-15', endMorning: true }, { startDate: '2026-12-15', endDate: '2026-12-17', startAfternoon: true })).toBe(false);
  });

  it('leaveHalvesOn: buoi nao nam trong don', () => {
    const span = { startDate: '2026-12-14', endDate: '2026-12-16', startAfternoon: true, endMorning: true };
    expect(leaveHalvesOn(span, '2026-12-14')).toEqual({ morning: false, afternoon: true });
    expect(leaveHalvesOn(span, '2026-12-15')).toEqual({ morning: true, afternoon: true });
    expect(leaveHalvesOn(span, '2026-12-16')).toEqual({ morning: true, afternoon: false });
    expect(leaveHalvesOn(span, '2026-12-17')).toEqual({ morning: false, afternoon: false });
  });
});
