import { describe, expect, it } from 'vitest';
import { addDays, mondayOf } from './RosterPanel';

// 11/12/2026: tuan cua bang xep ca bat dau thu Hai, tinh tren chuoi ngay (khong lech mui gio).
describe('RosterPanel - ngay trong tuan', () => {
  it('mondayOf tra ve thu Hai cua tuan, ke ca khi la Chu nhat', () => {
    expect(mondayOf('2026-12-11')).toBe('2026-12-07'); // thu Sau
    expect(mondayOf('2026-12-13')).toBe('2026-12-07'); // Chu nhat
    expect(mondayOf('2026-12-14')).toBe('2026-12-14'); // thu Hai
  });

  it('addDays qua thang va qua nam', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
