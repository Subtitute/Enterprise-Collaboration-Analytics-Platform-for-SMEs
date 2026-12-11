import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { ERROR_CODES, EVENT_TYPES, PERMISSIONS } from '@app/common-dto';
import { toGmt7DateString } from '../attendance/attendance-date.util';
import { ContractAppendix } from '../entities/contract-appendix.entity';
import { DimUser } from '../entities/dim-user.entity';
import { LaborContract } from '../entities/labor-contract.entity';
import { HandoverItem, OffboardingRequest, OffboardingStatus } from '../entities/offboarding-request.entity';
import { PayrollRun } from '../entities/payroll-run.entity';
import { Payslip } from '../entities/payslip.entity';
import { LeaveRequestsService } from '../leave-requests/leave-requests.service';
import { OutboxService } from '../outbox/outbox.service';
import { ScopeCaller, assertCanDecide, resolveScopeUserIds } from '../user-directory/user-directory';
import { WorkCalendarService } from '../work-calendar/work-calendar.service';
import { countWorkingDays } from '../work-calendar/work-calendar.util';
import { ContractsService } from '../contracts/contracts.service';
import { NoticeRule, addMonths, contractCovers, earliestLastDay, effectiveEndDate, noticeRule, resolveContractTerms, suggestSeverance } from '../contracts/contract-rules';
import { monthBounds } from '../payroll/payroll.service';
import { ApproveOffboardingDto, CreateOffboardingDto, OffboardingQueryDto, RejectOffboardingDto, UpdateHandoverDto, UpdateSettlementDto } from './dto/offboarding.dto';

const PRODUCER = 'hrm-service';
const OPEN_STATUSES = [OffboardingStatus.PENDING, OffboardingStatus.HANDOVER, OffboardingStatus.SETTLING];

/** Danh muc ban giao goi y khi duyet - nguoi duyet sua/them tuy cong viec. */
export const DEFAULT_HANDOVER_ITEMS: string[] = [
  'Bàn giao công việc đang thực hiện',
  'Bàn giao tài liệu, hồ sơ',
  'Bàn giao tài sản, thiết bị',
  'Thu hồi tài khoản và quyền truy cập',
];

export type OffboardingView = OffboardingRequest & {
  notice: NoticeRule & { earliestLastDay: string; shortfall: boolean };
};

function notFound(): NotFoundException {
  return new NotFoundException({ message: 'Không tìm thấy đơn nghỉ việc', errorCode: ERROR_CODES.OFFBOARDING_NOT_FOUND });
}

function invalidState(message = 'Đơn nghỉ việc không ở bước cho phép thao tác này'): ConflictException {
  return new ConflictException({ message, errorCode: ERROR_CODES.OFFBOARDING_INVALID_STATE });
}

function forbidden(): ForbiddenException {
  return new ForbiddenException({ message: 'Bạn không có quyền thao tác đơn nghỉ việc này', errorCode: ERROR_CODES.OFFBOARDING_FORBIDDEN });
}

/**
 * 10/12/2026: quy trinh nghi viec day du: don xin nghi -> duyet (chot ngay lam viec cuoi + danh muc ban
 * giao) -> ban giao -> chot luong cuoi (tro cap thoi viec, tien phep chua nghi vao ky luong thang nghi)
 * -> hoan tat (cham dut hop dong). Ky luong co phieu cua nhan vien phai khoa truoc khi hoan tat.
 */
@Injectable()
export class OffboardingService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly outboxService: OutboxService,
    private readonly contractsService: ContractsService,
    private readonly leaveRequestsService: LeaveRequestsService,
    private readonly workCalendarService: WorkCalendarService,
  ) {}

  async create(organizationId: string, caller: ScopeCaller, dto: CreateOffboardingDto): Promise<OffboardingView> {
    const userId = dto.userId ?? caller.userId;
    if (userId !== caller.userId) {
      if (!caller.permissions.includes(PERMISSIONS.OFFBOARDING_APPROVE)) throw forbidden();
      await assertCanDecide(this.dataSource, organizationId, caller, userId);
    }
    if (dto.requestedLastDay < toGmt7DateString(new Date())) throw invalidState('Ngày nghỉ dự kiến không được trước hôm nay');
    if (!(await this.dataSource.getRepository(DimUser).exists({ where: { organizationId, userId } }))) {
      throw new NotFoundException({ message: 'Không tìm thấy nhân viên', errorCode: ERROR_CODES.USER_NOT_FOUND });
    }
    const saved = await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`offboarding:${userId}`]);
      if (await manager.exists(OffboardingRequest, { where: { organizationId, userId, status: In(OPEN_STATUSES) } })) {
        throw new ConflictException({ message: 'Nhân viên đã có đơn nghỉ việc đang xử lý', errorCode: ERROR_CODES.OFFBOARDING_ALREADY_OPEN });
      }
      return manager.save(
        manager.create(OffboardingRequest, {
          organizationId,
          userId,
          requestedBy: caller.userId,
          reason: dto.reason.trim(),
          requestedLastDay: dto.requestedLastDay,
          status: OffboardingStatus.PENDING,
          handoverItems: [],
        }),
      );
    });
    return (await this.withNotice([saved]))[0];
  }

  async mine(organizationId: string, userId: string): Promise<OffboardingView[]> {
    const rows = await this.dataSource.getRepository(OffboardingRequest).find({ where: { organizationId, userId }, order: { createdAt: 'DESC' } });
    return this.withNotice(rows);
  }

  async list(organizationId: string, query: OffboardingQueryDto, caller: ScopeCaller): Promise<OffboardingView[]> {
    if (!caller.permissions.includes(PERMISSIONS.OFFBOARDING_APPROVE) && !caller.permissions.includes(PERMISSIONS.PAYROLL_MANAGE)) throw forbidden();
    const scope = await resolveScopeUserIds(this.dataSource, organizationId, caller);
    const rows = await this.dataSource.getRepository(OffboardingRequest).find({
      where: { organizationId, ...(query.status ? { status: query.status } : {}), ...(scope ? { userId: In(scope) } : {}) },
      order: { createdAt: 'DESC' },
    });
    return this.withNotice(rows);
  }

  async cancel(organizationId: string, id: string, caller: ScopeCaller): Promise<OffboardingView> {
    return this.mutate(organizationId, id, async (_manager, request) => {
      if (request.userId !== caller.userId && request.requestedBy !== caller.userId) throw forbidden();
      if (request.status !== OffboardingStatus.PENDING) throw invalidState();
      request.status = OffboardingStatus.CANCELLED;
    });
  }

  async approve(organizationId: string, id: string, caller: ScopeCaller, dto: ApproveOffboardingDto): Promise<OffboardingView> {
    return this.mutate(organizationId, id, async (manager, request) => {
      if (request.status !== OffboardingStatus.PENDING) throw invalidState();
      await assertCanDecide(this.dataSource, organizationId, caller, request.userId);
      request.status = OffboardingStatus.HANDOVER;
      request.lastWorkingDate = dto.lastWorkingDate ?? request.requestedLastDay;
      request.approverId = caller.userId;
      request.decisionNote = dto.note?.trim() || null;
      request.decidedAt = new Date();
      request.handoverItems = dto.handoverItems ?? DEFAULT_HANDOVER_ITEMS.map((title) => ({ title, done: false }));
      await this.recordDecision(manager, request, EVENT_TYPES.OFFBOARDING_APPROVED, caller.userId);
    });
  }

  async reject(organizationId: string, id: string, caller: ScopeCaller, dto: RejectOffboardingDto): Promise<OffboardingView> {
    return this.mutate(organizationId, id, async (manager, request) => {
      if (request.status !== OffboardingStatus.PENDING) throw invalidState();
      await assertCanDecide(this.dataSource, organizationId, caller, request.userId);
      request.status = OffboardingStatus.REJECTED;
      request.approverId = caller.userId;
      request.decisionNote = dto.note.trim();
      request.decidedAt = new Date();
      await this.recordDecision(manager, request, EVENT_TYPES.OFFBOARDING_REJECTED, caller.userId);
    });
  }

  async updateHandover(organizationId: string, id: string, caller: ScopeCaller, dto: UpdateHandoverDto): Promise<OffboardingView> {
    return this.mutate(organizationId, id, async (_manager, request) => {
      if (request.status !== OffboardingStatus.HANDOVER) throw invalidState();
      await assertCanDecide(this.dataSource, organizationId, caller, request.userId);
      request.handoverItems = dto.items.map<HandoverItem>((item) => ({ title: item.title.trim(), assigneeId: item.assigneeId ?? null, done: item.done, note: item.note?.trim() || null }));
    });
  }

  /** Ban giao xong -> cho chot luong cuoi; dien san goi y tro cap thoi viec va tien phep chua nghi. */
  async completeHandover(organizationId: string, id: string, caller: ScopeCaller): Promise<OffboardingView> {
    const request = await this.findOrFail(this.dataSource.manager, organizationId, id);
    if (request.status !== OffboardingStatus.HANDOVER) throw invalidState();
    await assertCanDecide(this.dataSource, organizationId, caller, request.userId);
    if (request.handoverItems.some((item) => !item.done)) {
      throw new BadRequestException({ message: 'Còn mục bàn giao chưa hoàn thành', errorCode: ERROR_CODES.OFFBOARDING_HANDOVER_INCOMPLETE });
    }
    const suggestion = await this.suggestSettlement(organizationId, request.userId, request.lastWorkingDate as string);
    return this.mutate(organizationId, id, async (_manager, current) => {
      if (current.status !== OffboardingStatus.HANDOVER) throw invalidState();
      current.status = OffboardingStatus.SETTLING;
      current.handoverCompletedAt = new Date();
      current.severanceAmount = suggestion.severanceAmount;
      current.unusedLeaveDays = suggestion.unusedLeaveDays;
      current.unusedLeaveAmount = suggestion.unusedLeaveAmount;
      current.settlementNote = suggestion.note;
    });
  }

  async updateSettlement(organizationId: string, id: string, dto: UpdateSettlementDto): Promise<OffboardingView> {
    return this.mutate(organizationId, id, async (manager, request) => {
      if (request.status !== OffboardingStatus.SETTLING) throw invalidState();
      const run = await this.runOfLastMonth(manager, request);
      if (run?.status === 'LOCKED') throw new ConflictException({ message: 'Kỳ lương của tháng nghỉ việc đã khoá', errorCode: ERROR_CODES.PAYROLL_RUN_LOCKED });
      request.severanceAmount = dto.severanceAmount;
      request.unusedLeaveDays = dto.unusedLeaveDays;
      request.unusedLeaveAmount = dto.unusedLeaveAmount;
      if (dto.note !== undefined) request.settlementNote = dto.note.trim() || null;
    });
  }

  /** Hoan tat: phieu luong thang nghi (gom cac khoan chot) da phat hanh, cham dut hop dong dang hieu luc. */
  async complete(organizationId: string, id: string, actorId: string): Promise<OffboardingView> {
    return this.mutate(organizationId, id, async (manager, request) => {
      if (request.status !== OffboardingStatus.SETTLING) throw invalidState();
      const run = await this.runOfLastMonth(manager, request);
      const issued = run?.status === 'LOCKED' && (await manager.exists(Payslip, { where: { runId: run.id, userId: request.userId } }));
      if (!issued) {
        throw new ConflictException({ message: 'Cần khoá kỳ lương tháng nghỉ việc (có phiếu lương của nhân viên) trước khi hoàn tất', errorCode: ERROR_CODES.OFFBOARDING_PAYROLL_NOT_LOCKED });
      }
      const lastDay = request.lastWorkingDate as string;
      const contracts = await manager.find(LaborContract, { where: { organizationId, userId: request.userId, status: 'ACTIVE' } });
      const appendices = contracts.length ? await manager.find(ContractAppendix, { where: { contractId: In(contracts.map((c) => c.id)) } }) : [];
      for (const contract of contracts) {
        const end = effectiveEndDate(contract, appendices.filter((appendix) => appendix.contractId === contract.id));
        if (contract.startDate > lastDay || (end && end < lastDay)) continue;
        await this.contractsService.terminate(organizationId, contract.id, { terminatedOn: lastDay, reason: `Nghỉ việc theo đơn: ${request.reason}` }, manager);
      }
      request.status = OffboardingStatus.COMPLETED;
      request.completedAt = new Date();
      request.completedBy = actorId;
    });
  }

  private async suggestSettlement(organizationId: string, userId: string, lastDay: string) {
    const contracts = await this.dataSource.getRepository(LaborContract).find({ where: { organizationId, userId } });
    const appendices = contracts.length ? await this.dataSource.getRepository(ContractAppendix).find({ where: { contractId: In(contracts.map((c) => c.id)) } }) : [];
    const current = contracts.find((contract) => contractCovers(contract, appendices.filter((a) => a.contractId === contract.id), lastDay, lastDay));
    const salary = current ? resolveContractTerms(current, appendices.filter((a) => a.contractId === current.id), lastDay).baseSalary : 0;
    const severance = suggestSeverance(contracts, lastDay, salary);
    const balance = await this.leaveRequestsService.getMyBalance(organizationId, userId);
    const unusedLeaveDays = Math.max(0, balance.remainingDays);
    // Don gia ngay phep = luong thang truoc lien ke / so ngay lam viec binh thuong cua thang do.
    const previous = monthBounds(addMonths(lastDay, -1).slice(0, 7));
    // 11/12/2026: ngay cong chuan theo lich rieng cua nguoi nghi viec.
    const book = await this.workCalendarService.loadUserBook(organizationId, userId, previous.start, previous.end);
    const standardDays = countWorkingDays(book, previous.start, previous.end);
    const unusedLeaveAmount = standardDays ? Math.round((unusedLeaveDays * salary) / standardDays) : 0;
    const note =
      `Gợi ý: trợ cấp thôi việc ${severance.years} năm (không đóng BHTN ${severance.uninsuredMonths}/${severance.totalMonths} tháng); ` +
      `${unusedLeaveDays} ngày phép còn lại × lương ${salary} / ${standardDays} ngày công tháng trước.`;
    return { severanceAmount: severance.amount, unusedLeaveDays, unusedLeaveAmount, note };
  }

  private runOfLastMonth(manager: EntityManager, request: OffboardingRequest): Promise<PayrollRun | null> {
    const { year, monthNumber } = monthBounds((request.lastWorkingDate as string).slice(0, 7));
    return manager.findOne(PayrollRun, { where: { organizationId: request.organizationId, year, month: monthNumber } });
  }

  private async recordDecision(manager: EntityManager, request: OffboardingRequest, eventType: string, actorId: string): Promise<void> {
    await this.outboxService.record(manager, {
      eventType,
      organizationId: request.organizationId,
      producer: PRODUCER,
      payload: { offboardingId: request.id, userId: request.userId, actorId, lastWorkingDate: request.lastWorkingDate ?? null },
    });
  }

  private async findOrFail(manager: EntityManager, organizationId: string, id: string, lock = false): Promise<OffboardingRequest> {
    const request = await manager.findOne(OffboardingRequest, { where: { id, organizationId }, ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
    if (!request) throw notFound();
    return request;
  }

  private async mutate(organizationId: string, id: string, apply: (manager: EntityManager, request: OffboardingRequest) => Promise<void>): Promise<OffboardingView> {
    const saved = await this.dataSource.transaction(async (manager) => {
      const request = await this.findOrFail(manager, organizationId, id, true);
      await apply(manager, request);
      return manager.save(request);
    });
    return (await this.withNotice([saved]))[0];
  }

  /** Thoi han bao truoc theo hop dong hieu luc luc nop don (Dieu 35 BLLD 2019) - canh bao, khong chan. */
  private async withNotice(requests: OffboardingRequest[]): Promise<OffboardingView[]> {
    if (!requests.length) return [];
    const contracts = await this.dataSource.getRepository(LaborContract).find({ where: { userId: In([...new Set(requests.map((r) => r.userId))]) } });
    const appendices = contracts.length ? await this.dataSource.getRepository(ContractAppendix).find({ where: { contractId: In(contracts.map((c) => c.id)) } }) : [];
    return requests.map((request) => {
      const submittedOn = toGmt7DateString(request.createdAt);
      const contract = contracts.find(
        (item) => item.userId === request.userId && contractCovers(item, appendices.filter((a) => a.contractId === item.id), submittedOn, submittedOn),
      );
      const rule = noticeRule(contract ? { ...contract, endDate: effectiveEndDate(contract, appendices.filter((a) => a.contractId === contract.id)) } : null);
      const earliest = earliestLastDay(submittedOn, rule);
      return Object.assign(request, { notice: { ...rule, earliestLastDay: earliest, shortfall: request.requestedLastDay < earliest } });
    });
  }
}
