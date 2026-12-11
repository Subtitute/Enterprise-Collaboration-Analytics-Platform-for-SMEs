import { ERROR_CODES } from '@app/common-dto';
import { DimUser } from '../entities/dim-user.entity';
import { Shift } from '../entities/shift.entity';
import { ShiftAssignment } from '../entities/shift-assignment.entity';
import { WorkSchedule } from '../entities/work-schedule.entity';
import { WorkScheduleAssignment } from '../entities/work-schedule-assignment.entity';
import { WorkRosterService } from './work-roster.service';

/** 11/12/2026: nhieu lich, ca va bang xep ca - mock thu cong DataSource theo tung entity. */
describe('WorkRosterService', () => {
  const org = 'org-1';
  const admin = { userId: 'u-admin', permissions: [], departmentId: null, dataScope: 'organization' as const };
  const self = { userId: 'u-1', permissions: [], departmentId: null, dataScope: 'self' as const };
  const baseSchedule = { workingWeekdays: [1, 2, 3, 4, 5], workStart: '08:00', workEnd: '17:00', lateGraceMinutes: 0, earlyLeaveGraceMinutes: 0, breakMinutes: 60 };
  const nightShift = { id: 'sh-night', organizationId: org, name: 'Ca đêm', code: 'D', startTime: '22:00', endTime: '06:00', breakMinutes: 30, lateGraceMinutes: 0, earlyLeaveGraceMinutes: 0, isActive: true };

  function setup(opts: { members?: number; shifts?: unknown[]; used?: number; schedule?: unknown } = {}) {
    const repos = new Map<unknown, Record<string, jest.Mock>>([
      [WorkSchedule, { find: jest.fn().mockResolvedValue([]), findOne: jest.fn().mockResolvedValue(opts.schedule ?? null), create: jest.fn((data) => ({ ...data })), save: jest.fn(async (row) => row), exists: jest.fn().mockResolvedValue(true) }],
      [WorkScheduleAssignment, { find: jest.fn().mockResolvedValue([]), delete: jest.fn(), upsert: jest.fn() }],
      [Shift, { find: jest.fn().mockResolvedValue(opts.shifts ?? [nightShift]), findOne: jest.fn(), create: jest.fn((data) => ({ ...data })), save: jest.fn(async (row) => row), delete: jest.fn() }],
      [ShiftAssignment, { find: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(opts.used ?? 0) }],
      [DimUser, { count: jest.fn().mockResolvedValue(opts.members ?? 1) }],
    ]);
    const tx = { upsert: jest.fn(), delete: jest.fn(), findOne: jest.fn(), exists: jest.fn().mockResolvedValue(true), update: jest.fn() };
    const dataSource = { getRepository: jest.fn((entity) => repos.get(entity)), transaction: jest.fn((work: any) => work(tx)) };
    const calendar = { getOrCreateSchedule: jest.fn().mockResolvedValue({}) };
    const periodLock = { assertOpen: jest.fn().mockResolvedValue(undefined) };
    const service = new WorkRosterService(dataSource as any, calendar as any, periodLock as any);
    return { service, repos, tx, periodLock };
  }

  async function errorOf(promise: Promise<unknown>): Promise<Record<string, unknown>> {
    try {
      await promise;
    } catch (err) {
      return (err as { response: Record<string, unknown> }).response;
    }
    throw new Error('Mong doi loi nhung khong co');
  }

  describe('lich lam viec', () => {
    it('tao lich moi: bat buoc co ten, khong phai mac dinh, weekday duoc sap xep', async () => {
      const { service, repos } = setup();
      await service.saveSchedule(org, null, { ...baseSchedule, workingWeekdays: [6, 1], name: '  Ca kho  ' });
      expect(repos.get(WorkSchedule)!.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ca kho', isDefault: false, workingWeekdays: [1, 6] }));
      expect((await errorOf(service.saveSchedule(org, null, { ...baseSchedule, name: ' ' }))).errorCode).toBe(ERROR_CODES.WORK_SCHEDULE_INVALID);
    });

    it('khong xoa duoc lich mac dinh; lich thuong xoa kem cac lan gan', async () => {
      const { service, tx } = setup();
      tx.findOne.mockResolvedValueOnce({ id: 's-1', isDefault: true });
      expect((await errorOf(service.deleteSchedule(org, 's-1'))).errorCode).toBe(ERROR_CODES.WORK_SCHEDULE_INVALID);
      tx.findOne.mockResolvedValueOnce({ id: 's-2', isDefault: false });
      await service.deleteSchedule(org, 's-2');
      expect(tx.delete).toHaveBeenCalledWith(WorkScheduleAssignment, { organizationId: org, scheduleId: 's-2' });
      expect(tx.delete).toHaveBeenCalledWith(WorkSchedule, { id: 's-2', organizationId: org });
    });

    it('gan lich: scheduleId null thi bo gan (quay ve lich ke thua)', async () => {
      const { service, repos } = setup();
      await service.assignSchedule(org, { targetType: 'DEPARTMENT', targetId: 'd-1', scheduleId: null });
      expect(repos.get(WorkScheduleAssignment)!.delete).toHaveBeenCalledWith({ organizationId: org, targetType: 'DEPARTMENT', targetId: 'd-1' });
      expect(repos.get(WorkScheduleAssignment)!.upsert).not.toHaveBeenCalled();
    });
  });

  describe('ca', () => {
    it('ca qua dem hop le; trung ky hieu tra SHIFT_INVALID', async () => {
      const { service, repos } = setup();
      await expect(service.saveShift(org, null, { name: 'Ca đêm', code: 'D', startTime: '22:00', endTime: '06:00' })).resolves.toMatchObject({ code: 'D' });
      repos.get(Shift)!.save.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: '23505' }));
      expect((await errorOf(service.saveShift(org, null, { name: 'Ca 2', code: 'D', startTime: '08:00', endTime: '12:00' }))).errorCode).toBe(ERROR_CODES.SHIFT_INVALID);
    });

    it('ca da tung duoc xep thi khong xoa', async () => {
      const { service, repos } = setup({ used: 3 });
      expect((await errorOf(service.deleteShift(org, 'sh-night'))).errorCode).toBe(ERROR_CODES.SHIFT_IN_USE);
      expect(repos.get(Shift)!.delete).not.toHaveBeenCalled();
    });
  });

  describe('bang xep ca', () => {
    it('luu: kiem tra ky cong cac thang cham vao, upsert ca / ngay nghi, xoa khi ve mac dinh', async () => {
      const { service, tx, periodLock } = setup();
      await service.saveRoster(
        org,
        [
          { userId: 'u-1', workDate: '2026-12-31', shiftId: 'sh-night' },
          { userId: 'u-1', workDate: '2027-01-01', shiftId: null },
          { userId: 'u-1', workDate: '2027-01-02', shiftId: 'DEFAULT' },
        ],
        admin,
      );
      expect(periodLock.assertOpen).toHaveBeenCalledWith(org, ['2026-12-31', '2027-01-01'], tx);
      expect(tx.upsert).toHaveBeenCalledWith(ShiftAssignment, expect.objectContaining({ workDate: '2026-12-31', shiftId: 'sh-night' }), expect.any(Array));
      expect(tx.upsert).toHaveBeenCalledWith(ShiftAssignment, expect.objectContaining({ workDate: '2027-01-01', shiftId: null }), expect.any(Array));
      expect(tx.delete).toHaveBeenCalledWith(ShiftAssignment, { organizationId: org, userId: 'u-1', workDate: '2027-01-02' });
    });

    it('nguoi ngoai pham vi -> 403, ca dang tat -> SHIFT_INVALID, qua 62 ngay -> SHIFT_INVALID', async () => {
      const { service, tx } = setup({ shifts: [{ ...nightShift, isActive: false }] });
      expect((await errorOf(service.saveRoster(org, [{ userId: 'u-2', workDate: '2026-12-01', shiftId: null }], self))).errorCode).toBe(ERROR_CODES.DEPARTMENT_SCOPE_FORBIDDEN);
      expect((await errorOf(service.saveRoster(org, [{ userId: 'u-1', workDate: '2026-12-01', shiftId: 'sh-night' }], admin))).errorCode).toBe(ERROR_CODES.SHIFT_INVALID);
      const longRange = [
        { userId: 'u-1', workDate: '2026-01-01', shiftId: null },
        { userId: 'u-1', workDate: '2026-04-01', shiftId: null },
      ];
      expect((await errorOf(service.saveRoster(org, longRange, admin))).errorCode).toBe(ERROR_CODES.SHIFT_INVALID);
      expect(tx.upsert).not.toHaveBeenCalled();
    });

    it('roster/me chi loc theo chinh nguoi goi', async () => {
      const { service, repos } = setup();
      await service.getRoster(org, '2026-12-01', '2026-12-31', admin, true);
      const where = repos.get(ShiftAssignment)!.find.mock.calls[0][0].where;
      expect(where.userId.value).toEqual(['u-admin']);
    });
  });
});
