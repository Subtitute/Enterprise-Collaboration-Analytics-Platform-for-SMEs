import { ERROR_CODES, EVENT_TYPES } from '@app/common-dto';
import { OvertimeMultiplierType, OvertimeRequestStatus } from '../entities/overtime-request.entity';
import { OvertimeRequestsService } from './overtime-requests.service';
import { CreateOvertimeRequestDto } from './dto/create-overtime-request.dto';

/**
 * 22/09/2026: Unit test cho OvertimeRequestsService - mirror phong cach mock thu cong cua
 * leave-requests.service.spec.ts/attendance-adjustments.service.spec.ts (khong boot NestJS module
 * hay DB that).
 */
describe('OvertimeRequestsService', () => {
  const organizationId = 'org-1';
  const userId = 'user-1';
  const overtimeId = 'ot-1';
  const approverId = 'approver-1';
  const workDate = '2026-09-22';

  function pendingOvertime(overrides: Record<string, unknown> = {}) {
    return {
      id: overtimeId,
      organizationId,
      userId,
      workDate,
      otStart: '18:00',
      otEnd: '20:00',
      multiplierType: OvertimeMultiplierType.WEEKDAY,
      multiplier: 1.5,
      estimatedHours: 2,
      reason: 'Chay deadline',
      status: OvertimeRequestStatus.PENDING,
      approverId: null,
      decisionNote: null,
      decidedAt: null,
      ...overrides,
    };
  }

  function createService(opts: {
    overtimeRepoMock?: { findOne: jest.Mock; find?: jest.Mock; create?: jest.Mock; save?: jest.Mock };
    managerMock?: { findOne?: jest.Mock; find?: jest.Mock; create?: jest.Mock; query?: jest.Mock; save: jest.Mock };
    assertOpen?: jest.Mock;
    caps?: { overtimeMonthlyCapHours: number; overtimeYearlyCapHours: number };
  } = {}) {
    // 10/12/2026: create() chay trong giao dich (khoa theo nguoi, doc gio da dang ky, luu + ghi outbox).
    const managerMock =
      opts.managerMock ??
      ({
        query: jest.fn().mockResolvedValue(undefined),
        find: jest.fn().mockResolvedValue([]),
        create: jest.fn((_entity: unknown, data: unknown) => data),
        save: jest.fn((entity: unknown) => Promise.resolve({ id: overtimeId, ...(entity as object) })),
      } as { query: jest.Mock; find: jest.Mock; create: jest.Mock; save: jest.Mock });
    const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };
    const overtimeRepoMock = opts.overtimeRepoMock ?? {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((data: unknown) => data),
      save: jest.fn((entity: unknown) => Promise.resolve({ id: overtimeId, ...(entity as object) })),
    };
    const outboxServiceMock = { record: jest.fn().mockResolvedValue(undefined) };
    // 04/11/2026: mac dinh ky cong dang mo.
    const periodLockServiceMock = { assertOpen: opts.assertOpen ?? jest.fn().mockResolvedValue(undefined) };

    // 10/12/2026: tran gio lam them lay tu chinh sach cua to chuc.
    const leavePolicyServiceMock = { getOrCreate: jest.fn().mockResolvedValue(opts.caps ?? { overtimeMonthlyCapHours: 40, overtimeYearlyCapHours: 200 }) };

    const service = new OvertimeRequestsService(dataSourceMock as any, overtimeRepoMock as any, outboxServiceMock as any, periodLockServiceMock as any, leavePolicyServiceMock as any);

    return { service, dataSourceMock, managerMock, overtimeRepoMock, outboxServiceMock, periodLockServiceMock };
  }

  // 04/11/2026: thang da khoa ky cong khong nhan don moi, khong duyet/tu choi duoc.
  describe('ky cong da khoa', () => {
    const locked = () => jest.fn().mockRejectedValue(Object.assign(new Error('locked'), { response: { errorCode: ERROR_CODES.TIMESHEET_PERIOD_LOCKED } }));
    const dto: CreateOvertimeRequestDto = { workDate, otStart: '18:00', otEnd: '20:00', multiplierType: OvertimeMultiplierType.WEEKDAY, reason: 'x' };

    it('create bi chan, khong luu', async () => {
      const { service, dataSourceMock, periodLockServiceMock } = createService({ assertOpen: locked() });
      await expect(service.create(organizationId, userId, dto)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.TIMESHEET_PERIOD_LOCKED } });
      expect(periodLockServiceMock.assertOpen).toHaveBeenCalledWith(organizationId, [workDate]);
      expect(dataSourceMock.transaction).not.toHaveBeenCalled();
    });

    it.each(['approve', 'reject'] as const)('%s bi chan trong giao dich, khong luu, khong ghi outbox', async (action) => {
      const managerMock = { findOne: jest.fn().mockResolvedValue(pendingOvertime()), save: jest.fn() };
      const { service, outboxServiceMock, periodLockServiceMock } = createService({
        overtimeRepoMock: { findOne: jest.fn().mockResolvedValue(pendingOvertime()) },
        managerMock,
        assertOpen: locked(),
      });
      await expect(service[action](organizationId, overtimeId, approverId, {})).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.TIMESHEET_PERIOD_LOCKED } });
      expect(periodLockServiceMock.assertOpen).toHaveBeenCalledWith(organizationId, [workDate], managerMock);
      expect(managerMock.save).not.toHaveBeenCalled();
      expect(outboxServiceMock.record).not.toHaveBeenCalled();
    });

    it('ky mo: van duyet binh thuong', async () => {
      const { service, periodLockServiceMock } = createService({
        overtimeRepoMock: { findOne: jest.fn().mockResolvedValue(pendingOvertime()) },
        managerMock: { findOne: jest.fn().mockResolvedValue(pendingOvertime()), save: jest.fn((entity: unknown) => Promise.resolve(entity)) },
      });
      await expect(service.approve(organizationId, overtimeId, approverId, {})).resolves.toMatchObject({ status: OvertimeRequestStatus.APPROVED });
      expect(periodLockServiceMock.assertOpen).toHaveBeenCalledTimes(1);
    });
  });

  describe('create', () => {
    it('tao yeu cau OT thanh cong, SERVER TU TINH multiplier tu multiplierType (khong nhan tu client)', async () => {
      const { service, managerMock, outboxServiceMock } = createService();
      const dto: CreateOvertimeRequestDto = {
        workDate,
        otStart: '18:00',
        otEnd: '20:30',
        multiplierType: OvertimeMultiplierType.HOLIDAY,
        reason: 'Ho tro trien khai',
      };

      const result = await service.create(organizationId, userId, dto);

      expect(result.status).toBe(OvertimeRequestStatus.PENDING);
      expect((result as any).multiplier).toBe(3.0);
      expect((result as any).estimatedHours).toBe(2.5);
      // 10/12/2026: khoa theo nguoi + su kien "co yeu cau moi" cho Quan ly.
      expect(managerMock.query).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock(hashtext($1))', [`overtime:${organizationId}:${userId}`]);
      expect(outboxServiceMock.record).toHaveBeenCalledWith(
        managerMock,
        expect.objectContaining({
          eventType: EVENT_TYPES.OVERTIME_REQUEST_CREATED,
          payload: { overtimeRequestId: overtimeId, userId, workDate, estimatedHours: 2.5 },
        }),
      );
    });

    it('tu choi neu gio ket thuc khong sau gio bat dau', async () => {
      const { service } = createService();
      const dto: CreateOvertimeRequestDto = {
        workDate,
        otStart: '20:00',
        otEnd: '18:00',
        multiplierType: OvertimeMultiplierType.WEEKDAY,
        reason: 'x',
      };

      await expect(service.create(organizationId, userId, dto)).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: ERROR_CODES.OVERTIME_REQUEST_INVALID_RANGE }),
      });
    });

    it('tu choi neu vuot tran 40h OT/thang (cong don cac yeu cau CHUA bi tu choi trong thang)', async () => {
      const managerMock = {
        query: jest.fn(),
        find: jest.fn().mockResolvedValue([
          pendingOvertime({ id: 'ot-existing-1', estimatedHours: 38, status: OvertimeRequestStatus.APPROVED }),
          pendingOvertime({ id: 'ot-existing-2', estimatedHours: 100, status: OvertimeRequestStatus.REJECTED }), // bi loai vi REJECTED
          pendingOvertime({ id: 'ot-other-month', workDate: '2026-08-10', estimatedHours: 20, status: OvertimeRequestStatus.APPROVED }), // thang khac
        ]),
        create: jest.fn(),
        save: jest.fn(),
      };
      const { service } = createService({ managerMock });
      const dto: CreateOvertimeRequestDto = {
        workDate,
        otStart: '18:00',
        otEnd: '21:00', // 3h -> 38 + 3 = 41 > 40
        multiplierType: OvertimeMultiplierType.WEEKDAY,
        reason: 'x',
      };

      await expect(service.create(organizationId, userId, dto)).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: ERROR_CODES.OVERTIME_MONTHLY_CAP_EXCEEDED, errorParams: { hours: 40 } }),
      });
      expect(managerMock.save).not.toHaveBeenCalled();
    });

    // 10/12/2026: tran theo nam va tran do doanh nghiep tu dat.
    it('tu choi neu vuot tran nam (cong ca cac thang khac trong nam)', async () => {
      const managerMock = {
        query: jest.fn(),
        find: jest.fn().mockResolvedValue([pendingOvertime({ workDate: '2026-03-02', estimatedHours: 199, status: OvertimeRequestStatus.APPROVED })]),
        create: jest.fn(),
        save: jest.fn(),
      };
      const { service } = createService({ managerMock });
      const dto: CreateOvertimeRequestDto = { workDate, otStart: '18:00', otEnd: '20:00', multiplierType: OvertimeMultiplierType.WEEKDAY, reason: 'x' };
      await expect(service.create(organizationId, userId, dto)).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: ERROR_CODES.OVERTIME_YEARLY_CAP_EXCEEDED, errorParams: { hours: 200 } }),
      });
      expect(managerMock.save).not.toHaveBeenCalled();
    });

    it('dung tran thang do doanh nghiep cau hinh', async () => {
      const { service } = createService({ caps: { overtimeMonthlyCapHours: 2, overtimeYearlyCapHours: 200 } });
      const dto: CreateOvertimeRequestDto = { workDate, otStart: '18:00', otEnd: '21:00', multiplierType: OvertimeMultiplierType.WEEKDAY, reason: 'x' };
      await expect(service.create(organizationId, userId, dto)).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: ERROR_CODES.OVERTIME_MONTHLY_CAP_EXCEEDED, errorParams: { hours: 2 } }),
      });
    });
  });

  describe('approve/reject - khoa pessimistic_write + re-check', () => {
    it('approve thanh cong: cap nhat status/approverId, ghi outbox OVERTIME_REQUEST_APPROVED', async () => {
      const preCheck = pendingOvertime();
      const locked = pendingOvertime();
      const managerMock = { findOne: jest.fn().mockResolvedValue(locked), save: jest.fn((e: unknown) => Promise.resolve(e)) };
      const overtimeRepoMock = { findOne: jest.fn().mockResolvedValue(preCheck) };
      const { service, outboxServiceMock } = createService({ overtimeRepoMock, managerMock });

      const result = await service.approve(organizationId, overtimeId, approverId, { decisionNote: 'OK' });

      expect(result.status).toBe(OvertimeRequestStatus.APPROVED);
      expect(managerMock.findOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
      );
      expect(outboxServiceMock.record).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          eventType: EVENT_TYPES.OVERTIME_REQUEST_APPROVED,
          payload: expect.objectContaining({ overtimeRequestId: overtimeId, userId, actorId: approverId }),
        }),
      );
    });

    it('tu choi ngay tu pre-check neu yeu cau da duoc xu ly truoc do', async () => {
      const alreadyDecided = pendingOvertime({ status: OvertimeRequestStatus.REJECTED });
      const overtimeRepoMock = { findOne: jest.fn().mockResolvedValue(alreadyDecided) };
      const { service, dataSourceMock } = createService({ overtimeRepoMock });

      await expect(service.approve(organizationId, overtimeId, approverId, {})).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: ERROR_CODES.OVERTIME_REQUEST_ALREADY_DECIDED }),
      });
      expect(dataSourceMock.transaction).not.toHaveBeenCalled();
    });

    it('tu choi neu row vua khoa BEN TRONG transaction da bi Manager khac quyet dinh truoc (stale pre-check)', async () => {
      const preCheck = pendingOvertime();
      const lockedAfterRace = pendingOvertime({ status: OvertimeRequestStatus.APPROVED, approverId: 'other-manager' });
      const managerMock = { findOne: jest.fn().mockResolvedValue(lockedAfterRace), save: jest.fn() };
      const overtimeRepoMock = { findOne: jest.fn().mockResolvedValue(preCheck) };
      const { service } = createService({ overtimeRepoMock, managerMock });

      await expect(service.reject(organizationId, overtimeId, approverId, {})).rejects.toMatchObject({
        response: expect.objectContaining({ errorCode: ERROR_CODES.OVERTIME_REQUEST_ALREADY_DECIDED }),
      });
      expect(managerMock.save).not.toHaveBeenCalled();
    });
  });
});
