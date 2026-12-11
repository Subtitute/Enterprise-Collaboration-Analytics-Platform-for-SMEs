// 10/12/2026: thung rac dung chung.
import { TrashService } from '@app/common-guard';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, LessThanOrEqual } from 'typeorm';
import { ERROR_CODES, EVENT_TYPES, PERMISSIONS, PayrollRunLockedPayload } from '@app/common-dto';
import { ContractAppendix } from '../entities/contract-appendix.entity';
import { LaborContract } from '../entities/labor-contract.entity';
import { OffboardingRequest, OffboardingStatus } from '../entities/offboarding-request.entity';
import { PayrollParameter } from '../entities/payroll-parameter.entity';
import { PayrollProfile } from '../entities/payroll-profile.entity';
import { PayrollRun, PayrollRunTotals } from '../entities/payroll-run.entity';
import { Payslip, PayslipManualInputs } from '../entities/payslip.entity';
import { TimesheetPeriod } from '../entities/timesheet-period.entity';
import { OutboxService } from '../outbox/outbox.service';
import { TimesheetDay, TimesheetMonthResult } from '../timesheets/timesheet-calculator';
import { ScopeCaller, resolveScopeUserIds } from '../user-directory/user-directory';
import { periodLockKey } from '../work-calendar/period-lock.service';
import { AppendixLike, contractCovers, resolveContractTerms } from '../contracts/contract-rules';
import { UpdatePayslipInputsDto } from './dto/payroll.dto';
import { FormulaError } from './formula';
import { buildPayslipVariables } from './payroll-catalog';
import { buildTaxBrackets, computePayslip, resolveParameters } from './payroll-engine';
import { PayrollSettingsService, formulaInvalid } from './payroll-settings.service';

const PRODUCER = 'hrm-service';
const EMPTY_INPUTS: PayslipManualInputs = { THUONG: 0, KHAU_TRU_KHAC: 0 };

function runNotFound(): NotFoundException {
  return new NotFoundException({ message: 'Không tìm thấy kỳ lương', errorCode: ERROR_CODES.PAYROLL_RUN_NOT_FOUND });
}

function runLocked(): ConflictException {
  return new ConflictException({ message: 'Kỳ lương đã khoá, không thể thay đổi', errorCode: ERROR_CODES.PAYROLL_RUN_LOCKED });
}

export function monthBounds(month: string): { start: string; end: string; year: number; monthNumber: number } {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(lastDay).padStart(2, '0')}`, year, monthNumber };
}

function runMonth(run: Pick<PayrollRun, 'year' | 'month'>): string {
  return `${run.year}-${String(run.month).padStart(2, '0')}`;
}

type ContractWithAppendices = { contract: LaborContract; appendices: AppendixLike[] };

/** Hop dong dung cho phieu luong: hop dong con hieu luc cuoi thang, khong co thi hop dong bat dau muon nhat trong thang. */
export function pickPayslipContract(items: ContractWithAppendices[], start: string, end: string): ContractWithAppendices | null {
  const covering = items.filter((item) => contractCovers(item.contract, item.appendices, start, end));
  const atEnd = covering.filter((item) => contractCovers(item.contract, item.appendices, end, end));
  const pool = atEnd.length ? atEnd : covering;
  return pool.sort((a, b) => (a.contract.startDate < b.contract.startDate ? 1 : -1))[0] ?? null;
}

/**
 * Doi hop dong/phu luc giua thang: luong co ban = binh quan theo ngay cong cua tung giai doan, de cong
 * thuc LUONG_CO_BAN * NGAY_CONG / CONG_CHUAN cho dung tong luong tung giai doan.
 */
export function blendedBaseSalary(items: ContractWithAppendices[], days: TimesheetDay[], fallback: number): number {
  let weighted = 0;
  let total = 0;
  for (const day of days) {
    if (!day.workValue) continue;
    const item = items.find((candidate) => contractCovers(candidate.contract, candidate.appendices, day.date, day.date));
    if (!item) continue;
    weighted += resolveContractTerms(item.contract, item.appendices, day.date).baseSalary * day.workValue;
    total += day.workValue;
  }
  return total > 0 ? weighted / total : fallback;
}

/** 10/12/2026: ky luong theo thang - tinh tu bang cong da khoa, khoa ky thi phat hanh phieu luong. */
@Injectable()
export class PayrollService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly settings: PayrollSettingsService,
    private readonly outboxService: OutboxService,
    // 10/12/2026: thung rac - xem trash/hrm-trash.ts.
    private readonly trashService: TrashService,
  ) {}

  listRuns(organizationId: string): Promise<PayrollRun[]> {
    return this.dataSource.getRepository(PayrollRun).find({ where: { organizationId }, order: { year: 'DESC', month: 'DESC' } });
  }

  async getRun(organizationId: string, id: string, caller: ScopeCaller) {
    const run = await this.dataSource.getRepository(PayrollRun).findOne({ where: { id, organizationId } });
    if (!run) throw runNotFound();
    const scope = await resolveScopeUserIds(this.dataSource, organizationId, caller);
    const payslips = await this.dataSource.getRepository(Payslip).find({
      where: { runId: id, ...(scope ? { userId: In(scope) } : {}) },
      order: { userId: 'ASC' },
    });
    // Nguoi xem theo pham vi phong ban chi thay tong cua phong minh, khong lo tong toan cong ty.
    const totals = scope ? this.totalsOf(payslips) : run.totals;
    return { ...run, totals, missingContractUserIds: scope ? run.missingContractUserIds.filter((userId) => scope.includes(userId)) : run.missingContractUserIds, payslips };
  }

  async createRun(organizationId: string, actorId: string, month: string): Promise<PayrollRun> {
    await this.settings.ensureDefaults(organizationId);
    const { year, monthNumber } = monthBounds(month);
    return this.dataSource.transaction(async (manager) => {
      // Cung khoa voi mo khoa ky cong: khong the mo khoa bang cong giua luc dang tinh luong.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [periodLockKey(organizationId, month)]);
      if (await manager.exists(PayrollRun, { where: { organizationId, year, month: monthNumber } })) {
        throw new ConflictException({ message: 'Kỳ lương tháng này đã tồn tại', errorCode: ERROR_CODES.PAYROLL_RUN_EXISTS });
      }
      const run = await manager.save(manager.create(PayrollRun, { organizationId, year, month: monthNumber, status: 'DRAFT', missingContractUserIds: [] }));
      return this.calculate(manager, run, actorId, new Map());
    });
  }

  async recalculate(organizationId: string, id: string, actorId: string): Promise<PayrollRun> {
    return this.dataSource.transaction(async (manager) => {
      const run = await this.lockDraft(manager, organizationId, id);
      return this.calculate(manager, run, actorId, await this.currentInputs(manager, run.id));
    });
  }

  /** Sua khoan nhap tay cua 1 phieu roi tinh lai ca ky (tong ky va thue phu thuoc vao nhau). */
  async updatePayslipInputs(organizationId: string, runId: string, payslipId: string, actorId: string, dto: UpdatePayslipInputsDto): Promise<Payslip> {
    return this.dataSource.transaction(async (manager) => {
      const run = await this.lockDraft(manager, organizationId, runId);
      const payslip = await manager.findOne(Payslip, { where: { id: payslipId, runId } });
      if (!payslip) throw new NotFoundException({ message: 'Không tìm thấy phiếu lương', errorCode: ERROR_CODES.PAYSLIP_NOT_FOUND });
      const inputs = await this.currentInputs(manager, run.id);
      inputs.set(payslip.userId, { THUONG: dto.bonus, KHAU_TRU_KHAC: dto.otherDeduction });
      await this.calculate(manager, run, actorId, inputs);
      return manager.findOneOrFail(Payslip, { where: { runId, userId: payslip.userId } });
    });
  }

  async lock(organizationId: string, id: string, actorId: string): Promise<PayrollRun> {
    return this.dataSource.transaction(async (manager) => {
      const run = await this.lockDraft(manager, organizationId, id);
      run.status = 'LOCKED';
      run.lockedAt = new Date();
      run.lockedBy = actorId;
      const saved = await manager.save(run);
      const payslips = await manager.find(Payslip, { where: { runId: id } });
      for (const payslip of payslips) {
        await this.outboxService.record(manager, {
          eventType: EVENT_TYPES.PAYSLIP_ISSUED,
          organizationId,
          producer: PRODUCER,
          payload: { payslipId: payslip.id, userId: payslip.userId, month: runMonth(run), actorId },
        });
      }
      // 10/12/2026: tong ca ky theo thanh phan luong - accounting-service lap chung tu hach toan luong (cho duyet).
      const totals = new Map<string, PayrollRunLockedPayload['components'][number]>();
      for (const line of payslips.flatMap((p) => p.lines)) {
        const item = totals.get(line.code) ?? { code: line.code, name: line.name, kind: line.kind, amount: 0 };
        item.amount += line.amount;
        totals.set(line.code, item);
      }
      const runLocked: PayrollRunLockedPayload = { runId: run.id, month: runMonth(run), employees: payslips.length, components: [...totals.values()], actorId };
      await this.outboxService.record(manager, {
        eventType: EVENT_TYPES.PAYROLL_RUN_LOCKED,
        organizationId,
        producer: PRODUCER,
        payload: runLocked as unknown as Record<string, unknown>,
      });
      return saved;
    });
  }

  async deleteRun(organizationId: string, id: string, actorId: string | null = null): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const run = await this.lockDraft(manager, organizationId, id);
      // 10/12/2026: chup ky luong nhap kem phieu luong vao thung rac roi moi xoa.
      const payslips = await manager.find(Payslip, { where: { runId: run.id } });
      await this.trashService.record(manager, { organizationId, entityType: 'payroll_run', entityId: run.id, title: `Kỳ lương ${runMonth(run)}`, snapshot: { run, payslips }, deletedBy: actorId });
      await manager.delete(Payslip, { runId: run.id });
      await manager.delete(PayrollRun, { id: run.id });
    });
  }

  /** Phieu luong cua chinh minh - chi ky da khoa (ban nhap co the con doi). */
  async myPayslips(organizationId: string, userId: string) {
    const runs = await this.dataSource.getRepository(PayrollRun).find({ where: { organizationId, status: 'LOCKED' } });
    if (!runs.length) return [];
    const months = new Map(runs.map((run) => [run.id, runMonth(run)]));
    const payslips = await this.dataSource.getRepository(Payslip).find({ where: { organizationId, userId, runId: In([...months.keys()]) } });
    return payslips
      .map((payslip) => ({ ...payslip, month: months.get(payslip.runId) as string }))
      .sort((a, b) => b.month.localeCompare(a.month));
  }

  async getPayslip(organizationId: string, id: string, caller: ScopeCaller) {
    const payslip = await this.dataSource.getRepository(Payslip).findOne({ where: { id, organizationId } });
    const run = payslip ? await this.dataSource.getRepository(PayrollRun).findOne({ where: { id: payslip.runId } }) : null;
    if (!payslip || !run) throw new NotFoundException({ message: 'Không tìm thấy phiếu lương', errorCode: ERROR_CODES.PAYSLIP_NOT_FOUND });
    const own = payslip.userId === caller.userId && run.status === 'LOCKED';
    if (!own) {
      const scope = caller.permissions.includes(PERMISSIONS.PAYROLL_VIEW) ? await resolveScopeUserIds(this.dataSource, organizationId, caller) : [];
      if (scope && !scope.includes(payslip.userId)) {
        throw new ForbiddenException({ message: 'Phiếu lương nằm ngoài phạm vi của bạn', errorCode: ERROR_CODES.DEPARTMENT_SCOPE_FORBIDDEN });
      }
    }
    return { ...payslip, month: runMonth(run), runStatus: run.status };
  }

  private async lockDraft(manager: EntityManager, organizationId: string, id: string): Promise<PayrollRun> {
    const run = await manager.findOne(PayrollRun, { where: { id, organizationId }, lock: { mode: 'pessimistic_write' } });
    if (!run) throw runNotFound();
    if (run.status !== 'DRAFT') throw runLocked();
    return run;
  }

  private async currentInputs(manager: EntityManager, runId: string): Promise<Map<string, PayslipManualInputs>> {
    const payslips = await manager.find(Payslip, { where: { runId }, select: ['userId', 'manualInputs'] });
    return new Map(payslips.map((payslip) => [payslip.userId, payslip.manualInputs]));
  }

  private totalsOf(payslips: Payslip[]): PayrollRunTotals {
    return payslips.reduce<PayrollRunTotals>(
      (totals, payslip) => ({
        employees: totals.employees + 1,
        gross: totals.gross + payslip.gross,
        deductions: totals.deductions + payslip.deductions,
        net: totals.net + payslip.net,
        employerCost: totals.employerCost + payslip.employerCost,
      }),
      { employees: 0, gross: 0, deductions: 0, net: 0, employerCost: 0 },
    );
  }

  /** Tinh lai toan bo phieu luong cua ky (xoa roi ghi lai), giu khoan nhap tay theo nhan vien. */
  private async calculate(manager: EntityManager, run: PayrollRun, actorId: string, inputs: Map<string, PayslipManualInputs>): Promise<PayrollRun> {
    const month = runMonth(run);
    const { start, end } = monthBounds(month);
    const organizationId = run.organizationId;

    const period = await manager.findOne(TimesheetPeriod, { where: { organizationId, year: run.year, month: run.month } });
    if (period?.status !== 'LOCKED' || !period.snapshot) {
      throw new BadRequestException({ message: 'Phải khoá kỳ công tháng này trước khi tính lương', errorCode: ERROR_CODES.PAYROLL_TIMESHEET_NOT_LOCKED });
    }
    const timesheet = period.snapshot as TimesheetMonthResult;

    const components = await this.settings.activeComponents(organizationId, manager);
    const parameterRows = await manager.find(PayrollParameter, { where: { organizationId, effectiveFrom: LessThanOrEqual(end) } });
    const params = resolveParameters(parameterRows, end);
    let brackets;
    try {
      brackets = buildTaxBrackets(params);
    } catch (err) {
      throw formulaInvalid((err as Error).message);
    }

    const contracts = await manager.find(LaborContract, { where: { organizationId, startDate: LessThanOrEqual(end) } });
    const appendices = contracts.length ? await manager.find(ContractAppendix, { where: { contractId: In(contracts.map((c) => c.id)) } }) : [];
    const byUser = new Map<string, ContractWithAppendices[]>();
    for (const contract of contracts) {
      const list = byUser.get(contract.userId) ?? [];
      list.push({ contract, appendices: appendices.filter((appendix) => appendix.contractId === contract.id) });
      byUser.set(contract.userId, list);
    }
    const profiles = new Map((await manager.find(PayrollProfile, { where: { organizationId } })).map((profile) => [profile.userId, profile]));
    const settlements = await manager.find(OffboardingRequest, {
      where: { organizationId, status: In([OffboardingStatus.SETTLING, OffboardingStatus.COMPLETED]) },
    });
    const settlementOf = (userId: string) => settlements.find((item) => item.userId === userId && item.lastWorkingDate && item.lastWorkingDate >= start && item.lastWorkingDate <= end);

    const timesheetUsers = new Map(timesheet.users.map((user) => [user.row.userId, user]));
    const userIds = new Set([...timesheetUsers.keys(), ...byUser.keys()]);
    const payslips: Payslip[] = [];
    const missing: string[] = [];
    for (const userId of userIds) {
      const items = byUser.get(userId) ?? [];
      const chosen = pickPayslipContract(items, start, end);
      if (!chosen) {
        if (timesheetUsers.has(userId)) missing.push(userId);
        continue;
      }
      const sheet = timesheetUsers.get(userId);
      const terms = resolveContractTerms(chosen.contract, chosen.appendices, end);
      const days = sheet?.days ?? [];
      const manual = inputs.get(userId) ?? EMPTY_INPUTS;
      const settlement = settlementOf(userId);
      const variables = buildPayslipVariables({
        terms: { ...terms, baseSalary: blendedBaseSalary(items, days, terms.baseSalary) },
        contractType: chosen.contract.type,
        row: sheet?.row ?? null,
        days,
        // 11/12/2026: cong chuan va gio chuan/ngay theo lich/ca rieng cua nguoi nay; ban chup ky cong cu chua co thi dung
        // gia tri chung cua to chuc.
        standardDays: sheet?.row.standardDays ?? timesheet.standardDays,
        hoursPerDay: sheet?.row.expectedDays ? sheet.row.totalExpectedHours / sheet.row.expectedDays : timesheet.schedule.hoursPerDay,
        dependents: profiles.get(userId)?.dependents ?? 0,
        manual,
        severance: settlement?.severanceAmount ?? 0,
        unusedLeaveAmount: settlement?.unusedLeaveAmount ?? 0,
        params,
      });
      let result;
      try {
        result = computePayslip(components, variables, brackets);
      } catch (err) {
        if (err instanceof FormulaError) {
          throw new BadRequestException({
            message: `Không tính được phiếu lương (nhân viên ${userId}): ${err.message}`,
            errorCode: ERROR_CODES.PAYROLL_CALCULATION_FAILED,
            errorParams: { userId, detail: err.message },
          });
        }
        throw err;
      }
      payslips.push(manager.create(Payslip, { runId: run.id, organizationId, userId, contractId: chosen.contract.id, variables, manualInputs: manual, ...result }));
    }

    await manager.delete(Payslip, { runId: run.id });
    if (payslips.length) await manager.save(payslips);
    run.totals = this.totalsOf(payslips);
    run.missingContractUserIds = missing;
    run.calculatedAt = new Date();
    run.calculatedBy = actorId;
    return manager.save(run);
  }
}
