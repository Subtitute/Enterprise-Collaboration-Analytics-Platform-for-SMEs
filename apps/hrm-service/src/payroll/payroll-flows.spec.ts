import { FindOperator } from 'typeorm';
import { ERROR_CODES, EVENT_TYPES, PERMISSIONS } from '@app/common-dto';
import { ContractsService } from '../contracts/contracts.service';
import { DimUser } from '../entities/dim-user.entity';
import { LaborContract, LaborContractType } from '../entities/labor-contract.entity';
import { OffboardingRequest, OffboardingStatus } from '../entities/offboarding-request.entity';
import { PayrollRun } from '../entities/payroll-run.entity';
import { Payslip } from '../entities/payslip.entity';
import { TimesheetPeriod } from '../entities/timesheet-period.entity';
import { OffboardingService } from '../offboarding/offboarding.service';
import { buildCalendarBook } from '../work-calendar/work-calendar.util';
import { PayrollService } from './payroll.service';
import { PayrollSettingsService } from './payroll-settings.service';

/**
 * 10/12/2026: luong nghiep vu ky luong va nghi viec tren 1 EntityManager gia lap trong bo nho (loc dung
 * where/In/LessThanOrEqual) - phep tinh chi tiet da co o payroll-engine.spec.ts.
 */
const ENTITY = Symbol('entity');

function matchOperator(op: FindOperator<unknown>, value: unknown): boolean {
  switch (op.type) {
    case 'in':
      return (op.value as unknown as unknown[]).includes(value);
    case 'lessThanOrEqual':
      return (value as string | number) <= (op.value as string | number);
    case 'isNull':
      return value == null;
    case 'not':
      return !(op.value instanceof FindOperator ? matchOperator(op.value, value) : value === op.value);
    default:
      throw new Error(`Chua ho tro toan tu ${op.type}`);
  }
}

function createFakeDb() {
  const tables = new Map<unknown, any[]>();
  const table = (entity: unknown) => tables.get(entity) ?? tables.set(entity, []).get(entity)!;
  const matches = (row: any, where: any) =>
    Object.entries(where ?? {}).every(([key, cond]) => (cond instanceof FindOperator ? matchOperator(cond, row[key]) : row[key] === cond));
  let seq = 0;
  const manager: any = {
    query: jest.fn().mockResolvedValue([]),
    find: async (entity: unknown, options: any = {}) => table(entity).filter((row) => matches(row, options.where)),
    findOne: async (entity: unknown, options: any = {}) => table(entity).find((row) => matches(row, options.where)) ?? null,
    findOneOrFail: async (entity: unknown, options: any = {}) => {
      const row = table(entity).find((item) => matches(item, options.where));
      if (!row) throw new Error('not found');
      return row;
    },
    exists: async (entity: unknown, options: any = {}) => table(entity).some((row) => matches(row, options.where)),
    count: async (entity: unknown, options: any = {}) => table(entity).filter((row) => matches(row, options.where)).length,
    create: (entity: unknown, value: object) => Object.assign(Object.defineProperty({}, ENTITY, { value: entity }), value),
    save: async (value: any) => {
      for (const item of Array.isArray(value) ? value : [value]) {
        const rows = table(item[ENTITY]);
        if (!item.id) item.id = `id-${++seq}`;
        if (!item.createdAt) item.createdAt = new Date();
        if (!rows.includes(item)) rows.push(item);
      }
      return value;
    },
    delete: async (entity: unknown, where: any) => tables.set(entity, table(entity).filter((row) => !matches(row, where))),
    update: async (entity: unknown, where: any, patch: object) => table(entity).filter((row) => matches(row, where)).forEach((row) => Object.assign(row, patch)),
    transaction: (work: (m: unknown) => unknown) => work(manager),
  };
  const repository = (entity: unknown) => ({
    find: (options?: any) => manager.find(entity, options),
    findOne: (options?: any) => manager.findOne(entity, options),
    exists: (options?: any) => manager.exists(entity, options),
    count: (options?: any) => manager.count(entity, options),
    create: (value: object) => manager.create(entity, value),
    save: (value: any) => manager.save(value),
    delete: (where: any) => manager.delete(entity, where),
  });
  const dataSource: any = { manager, transaction: (work: (m: unknown) => unknown) => work(manager), getRepository: repository };
  const seed = (entity: unknown, rows: object[]) => rows.map((row) => manager.save(manager.create(entity, row)));
  return { dataSource, manager, table, seed };
}

const ORG = 'org-1';
const ADMIN = '11111111-1111-4111-8111-111111111111';
const AN = '22222222-2222-4222-8222-222222222222';
const BINH = '33333333-3333-4333-8333-333333333333';
const admin = {
  userId: ADMIN,
  permissions: [PERMISSIONS.PAYROLL_VIEW, PERMISSIONS.PAYROLL_MANAGE, PERMISSIONS.OFFBOARDING_APPROVE],
  departmentId: null,
  dataScope: 'organization' as const,
};
const row = (userId: string, paidDays: number) => ({
  row: { userId, paidDays, actualDays: paidDays, offDayWorkDays: 0, paidLeaveDays: 0, unpaidLeaveDays: 0, paidHolidayDays: 0, absentDays: 0, lateCount: 0, earlyLeaveCount: 0 },
  days: [],
  exceptions: [],
});

function setup(options: { timesheetLocked?: boolean } = {}) {
  const db = createFakeDb();
  const outbox = { record: jest.fn().mockResolvedValue(undefined) };
  db.seed(DimUser, [ADMIN, AN, BINH].map((userId) => ({ userId, organizationId: ORG, departmentId: null })));
  db.seed(LaborContract, [
    { organizationId: ORG, userId: AN, contractNumber: 'HD-01', type: LaborContractType.INDEFINITE, startDate: '2026-01-01', endDate: null, baseSalary: 21_000_000, insuranceSalary: 21_000_000, allowances: [], status: 'ACTIVE', createdBy: ADMIN },
  ]);
  db.seed(TimesheetPeriod, [
    {
      organizationId: ORG,
      year: 2026,
      month: 11,
      status: options.timesheetLocked === false ? 'OPEN' : 'LOCKED',
      snapshot: { month: '2026-11', schedule: { hoursPerDay: 8 }, standardDays: 21, users: [row(AN, 21), row(BINH, 21)] },
    },
  ]);
  // 10/12/2026: thung rac (TrashService) duoc mock.
  const trash = { record: jest.fn().mockResolvedValue(undefined), register: jest.fn() };
  const settings = new PayrollSettingsService(db.dataSource, trash as any);
  const payroll = new PayrollService(db.dataSource, settings, outbox as any, trash as any);
  const contracts = new ContractsService(db.dataSource, outbox as any);
  const leave = { getMyBalance: jest.fn().mockResolvedValue({ remainingDays: 3 }) };
  const calendar = {
    loadBook: jest.fn(async (_org: string, from: string, to: string) =>
      buildCalendarBook({ workingWeekdays: [1, 2, 3, 4, 5], workStart: '08:00', workEnd: '17:00', lateGraceMinutes: 0, earlyLeaveGraceMinutes: 0, breakMinutes: 60 }, [], from, to),
    ),
    // 11/12/2026: offboarding doc lich rieng cua nguoi nghi viec.
    loadUserBook: jest.fn(async (_org: string, _userId: string, from: string, to: string) =>
      buildCalendarBook({ workingWeekdays: [1, 2, 3, 4, 5], workStart: '08:00', workEnd: '17:00', lateGraceMinutes: 0, earlyLeaveGraceMinutes: 0, breakMinutes: 60 }, [], from, to),
    ),
  };
  const offboarding = new OffboardingService(db.dataSource, outbox as any, contracts, leave as any, calendar as any);
  return { ...db, outbox, payroll, offboarding };
}

describe('PayrollService', () => {
  it('chua khoa ky cong -> 400 PAYROLL_TIMESHEET_NOT_LOCKED', async () => {
    const { payroll } = setup({ timesheetLocked: false });
    await expect(payroll.createRun(ORG, ADMIN, '2026-11')).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.PAYROLL_TIMESHEET_NOT_LOCKED }),
    });
  });

  it('tinh phieu luong tu bang cong khoa + hop dong, liet ke nguoi chua co hop dong', async () => {
    const { payroll, table } = setup();
    const run = await payroll.createRun(ORG, ADMIN, '2026-11');
    const [payslip] = table(Payslip);
    expect(table(Payslip)).toHaveLength(1);
    expect(payslip.userId).toBe(AN);
    // 21tr - BH 10,5% (2.205.000) - thue 5% x (21tr - 2.205.000 - 15,5tr)
    expect(payslip.gross).toBe(21_000_000);
    expect(payslip.net).toBe(21_000_000 - 2_205_000 - 164_750);
    expect(run.missingContractUserIds).toEqual([BINH]);
    expect(run.totals).toMatchObject({ employees: 1, net: payslip.net });
    await expect(payroll.createRun(ORG, ADMIN, '2026-11')).rejects.toMatchObject({ response: expect.objectContaining({ errorCode: ERROR_CODES.PAYROLL_RUN_EXISTS }) });
  });

  it('sua khoan nhap tay tinh lai phieu; khoa ky phat hanh phieu va chan sua', async () => {
    const { payroll, table, outbox } = setup();
    const run = await payroll.createRun(ORG, ADMIN, '2026-11');
    const updated = await payroll.updatePayslipInputs(ORG, run.id, table(Payslip)[0].id, ADMIN, { bonus: 1_000_000, otherDeduction: 0 });
    expect(updated.gross).toBe(22_000_000);
    expect(updated.manualInputs).toEqual({ THUONG: 1_000_000, KHAU_TRU_KHAC: 0 });

    await payroll.lock(ORG, run.id, ADMIN);
    expect(outbox.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ eventType: EVENT_TYPES.PAYSLIP_ISSUED, payload: expect.objectContaining({ userId: AN, month: '2026-11' }) }));
    await expect(payroll.recalculate(ORG, run.id, ADMIN)).rejects.toMatchObject({ response: expect.objectContaining({ errorCode: ERROR_CODES.PAYROLL_RUN_LOCKED }) });
    expect(await payroll.myPayslips(ORG, AN)).toEqual([expect.objectContaining({ month: '2026-11', gross: 22_000_000 })]);
    expect(await payroll.myPayslips(ORG, BINH)).toEqual([]);
  });
});

describe('OffboardingService', () => {
  const LAST_DAY = '2099-01-30';

  it('nhan vien tu nop don; lap thay nguoi khac can quyen duyet; khong mo 2 don cung luc', async () => {
    const { offboarding } = setup();
    const an = { userId: AN, permissions: [], departmentId: null, dataScope: 'self' as const };
    const created = await offboarding.create(ORG, an, { requestedLastDay: LAST_DAY, reason: 'Chuyển công tác' });
    expect(created).toMatchObject({ status: OffboardingStatus.PENDING, requestedBy: AN });
    expect(created.notice).toMatchObject({ days: 45, shortfall: false });
    await expect(offboarding.create(ORG, an, { requestedLastDay: LAST_DAY, reason: 'x' })).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.OFFBOARDING_ALREADY_OPEN }),
    });
    await expect(offboarding.create(ORG, an, { userId: BINH, requestedLastDay: LAST_DAY, reason: 'x' })).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.OFFBOARDING_FORBIDDEN }),
    });
  });

  it('duyet -> ban giao -> chot luong cuoi -> hoan tat cham dut hop dong', async () => {
    const { offboarding, outbox, seed, table } = setup();
    const created = await offboarding.create(ORG, admin, { userId: AN, requestedLastDay: LAST_DAY, reason: 'Nghỉ việc' });

    const approved = await offboarding.approve(ORG, created.id, admin, {});
    expect(approved.status).toBe(OffboardingStatus.HANDOVER);
    expect(approved.lastWorkingDate).toBe(LAST_DAY);
    expect(approved.handoverItems).toHaveLength(4);
    expect(outbox.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ eventType: EVENT_TYPES.OFFBOARDING_APPROVED }));

    await expect(offboarding.completeHandover(ORG, created.id, admin)).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.OFFBOARDING_HANDOVER_INCOMPLETE }),
    });
    await offboarding.updateHandover(ORG, created.id, admin, { items: approved.handoverItems.map((item) => ({ ...item, done: true })) });
    const settling = await offboarding.completeHandover(ORG, created.id, admin);
    // Thang 12/2098 co 23 ngay lam viec (thu 2-6); 3 ngay phep x 21tr / 23. Hop dong co dong BHTN -> tro cap 0.
    expect(settling).toMatchObject({ status: OffboardingStatus.SETTLING, severanceAmount: 0, unusedLeaveDays: 3, unusedLeaveAmount: Math.round((3 * 21_000_000) / 23) });

    await expect(offboarding.complete(ORG, created.id, ADMIN)).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.OFFBOARDING_PAYROLL_NOT_LOCKED }),
    });
    const [run] = await Promise.all(seed(PayrollRun, [{ organizationId: ORG, year: 2099, month: 1, status: 'LOCKED' }]));
    await Promise.all(seed(Payslip, [{ runId: run.id, organizationId: ORG, userId: AN }]));
    await expect(offboarding.updateSettlement(ORG, created.id, { severanceAmount: 1, unusedLeaveDays: 0, unusedLeaveAmount: 0 })).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.PAYROLL_RUN_LOCKED }),
    });

    const done = await offboarding.complete(ORG, created.id, ADMIN);
    expect(done.status).toBe(OffboardingStatus.COMPLETED);
    expect(table(LaborContract)[0]).toMatchObject({ status: 'TERMINATED', terminatedOn: LAST_DAY });
    expect((table(OffboardingRequest)[0] as OffboardingRequest).completedBy).toBe(ADMIN);
  });
});
