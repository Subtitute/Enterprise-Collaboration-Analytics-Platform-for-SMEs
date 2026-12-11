import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Not } from 'typeorm';
import { ERROR_CODES, EVENT_TYPES, PERMISSIONS } from '@app/common-dto';
import { toGmt7DateString } from '../attendance/attendance-date.util';
import { ContractAppendix } from '../entities/contract-appendix.entity';
import { DimUser } from '../entities/dim-user.entity';
import { LaborContract } from '../entities/labor-contract.entity';
import { OutboxService } from '../outbox/outbox.service';
import { ScopeCaller, resolveScopeUserIds } from '../user-directory/user-directory';
import { addDays, daysInclusive } from '../work-calendar/work-calendar.util';
import { ContractQueryDto, CreateAppendixDto, CreateContractDto, TerminateContractDto, UpdateContractDto } from './dto/contracts.dto';
import { ContractState, contractState, effectiveEndDate, findContractTermError, resolveContractTerms } from './contract-rules';

const PRODUCER = 'hrm-service';
/** Nhac truoc 30 ngay - du thoi gian bao truoc gia han/khong gia han (Dieu 45 BLLD 2019 yeu cau 15 ngay). */
export const EXPIRY_NOTICE_DAYS = 30;

export type ContractView = LaborContract & {
  appendices: ContractAppendix[];
  effectiveEndDate: string | null;
  state: ContractState;
  currentTerms: ReturnType<typeof resolveContractTerms>;
};

function notFound(): NotFoundException {
  return new NotFoundException({ message: 'Không tìm thấy hợp đồng', errorCode: ERROR_CODES.CONTRACT_NOT_FOUND });
}

function invalidTerm(message: string): BadRequestException {
  return new BadRequestException({ message, errorCode: ERROR_CODES.CONTRACT_INVALID_TERM });
}

/** 10/12/2026: hop dong lao dong + phu luc; ban PDF luu o Document Service (chi giu documentId). */
@Injectable()
export class ContractsService {
  private readonly logger = new Logger(ContractsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly outboxService: OutboxService,
  ) {}

  async list(organizationId: string, query: ContractQueryDto, caller: ScopeCaller): Promise<ContractView[]> {
    const scope = await resolveScopeUserIds(this.dataSource, organizationId, caller);
    if (query.userId && scope && !scope.includes(query.userId)) return [];
    const userFilter = query.userId ?? (scope ? In(scope) : undefined);
    const contracts = await this.dataSource.getRepository(LaborContract).find({
      where: { organizationId, ...(userFilter ? { userId: userFilter } : {}) },
      order: { startDate: 'DESC' },
    });
    const today = toGmt7DateString(new Date());
    let views = await this.withAppendices(contracts, today);
    if (query.state) views = views.filter((view) => view.state === query.state);
    if (query.expiringWithinDays) {
      const limit = addDays(today, query.expiringWithinDays);
      views = views.filter((view) => view.state === 'ACTIVE' && view.effectiveEndDate && view.effectiveEndDate <= limit);
    }
    return views;
  }

  async mine(organizationId: string, userId: string): Promise<ContractView[]> {
    const contracts = await this.dataSource.getRepository(LaborContract).find({ where: { organizationId, userId }, order: { startDate: 'DESC' } });
    return this.withAppendices(contracts, toGmt7DateString(new Date()));
  }

  async get(organizationId: string, id: string, caller: ScopeCaller): Promise<ContractView> {
    const contract = await this.findOrFail(this.dataSource.manager, organizationId, id);
    if (contract.userId !== caller.userId) {
      const scope = caller.permissions.includes(PERMISSIONS.CONTRACT_VIEW) ? await resolveScopeUserIds(this.dataSource, organizationId, caller) : [];
      if (scope && !scope.includes(contract.userId)) {
        throw new ForbiddenException({ message: 'Hợp đồng nằm ngoài phạm vi của bạn', errorCode: ERROR_CODES.DEPARTMENT_SCOPE_FORBIDDEN });
      }
    }
    const [view] = await this.withAppendices([contract], toGmt7DateString(new Date()));
    return view;
  }

  async create(organizationId: string, actorId: string, dto: CreateContractDto): Promise<ContractView> {
    const endDate = dto.endDate ?? null;
    const termError = findContractTermError(dto.type, dto.startDate, endDate);
    if (termError) throw invalidTerm(termError);
    this.assertUniqueAllowances(dto.allowances ?? []);
    if (!(await this.dataSource.getRepository(DimUser).exists({ where: { organizationId, userId: dto.userId } }))) {
      throw new NotFoundException({ message: 'Không tìm thấy nhân viên', errorCode: ERROR_CODES.USER_NOT_FOUND });
    }
    const saved = await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`contract:${dto.userId}`]);
      await this.assertNoOverlap(manager, organizationId, dto.userId, dto.startDate, endDate, null);
      return manager.save(
        manager.create(LaborContract, {
          organizationId,
          userId: dto.userId,
          contractNumber: dto.contractNumber.trim(),
          type: dto.type,
          startDate: dto.startDate,
          endDate,
          baseSalary: dto.baseSalary,
          insuranceSalary: dto.insuranceSalary,
          allowances: dto.allowances ?? [],
          documentId: dto.documentId ?? null,
          note: dto.note?.trim() || null,
          status: 'ACTIVE',
          createdBy: actorId,
        }),
      );
    });
    return (await this.withAppendices([saved], toGmt7DateString(new Date())))[0];
  }

  async update(organizationId: string, id: string, dto: UpdateContractDto): Promise<ContractView> {
    const repo = this.dataSource.getRepository(LaborContract);
    const contract = await this.findOrFail(this.dataSource.manager, organizationId, id);
    if (dto.contractNumber !== undefined) contract.contractNumber = dto.contractNumber.trim();
    if (dto.documentId !== undefined) contract.documentId = dto.documentId;
    if (dto.note !== undefined) contract.note = dto.note.trim() || null;
    const saved = await repo.save(contract);
    return (await this.withAppendices([saved], toGmt7DateString(new Date())))[0];
  }

  /**
   * Phu luc: doi luong/phu cap, hoac gia han. Phu luc sua thoi han chi ky 1 lan va khong doi loai hop
   * dong (Dieu 14 ND 145/2020) - thoi han moi van phai hop le voi loai hop dong.
   */
  async addAppendix(organizationId: string, id: string, actorId: string, dto: CreateAppendixDto): Promise<ContractView> {
    if (dto.baseSalary === undefined && dto.insuranceSalary === undefined && dto.allowances === undefined && dto.endDate === undefined) {
      throw invalidTerm('Phụ lục phải thay đổi ít nhất 1 điều khoản');
    }
    this.assertUniqueAllowances(dto.allowances ?? []);
    const saved = await this.dataSource.transaction(async (manager) => {
      const contract = await this.findOrFail(manager, organizationId, id);
      if (contract.status !== 'ACTIVE') throw new ConflictException({ message: 'Hợp đồng đã chấm dứt', errorCode: ERROR_CODES.CONTRACT_NOT_ACTIVE });
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`contract:${contract.userId}`]);
      const appendices = await manager.find(ContractAppendix, { where: { contractId: id } });
      if (dto.effectiveDate < contract.startDate) throw invalidTerm('Ngày hiệu lực phụ lục phải từ ngày bắt đầu hợp đồng');
      if (dto.endDate !== undefined) {
        if (appendices.some((appendix) => appendix.endDate)) throw invalidTerm('Phụ lục sửa thời hạn hợp đồng chỉ được ký 1 lần');
        const currentEnd = effectiveEndDate(contract, appendices);
        if (!currentEnd || dto.endDate <= currentEnd) throw invalidTerm('Ngày kết thúc mới phải sau ngày kết thúc hiện tại');
        const termError = findContractTermError(contract.type, contract.startDate, dto.endDate);
        if (termError) throw invalidTerm(termError);
        await this.assertNoOverlap(manager, organizationId, contract.userId, contract.startDate, dto.endDate, contract.id);
      }
      await manager.save(
        manager.create(ContractAppendix, {
          contractId: id,
          organizationId,
          appendixNumber: dto.appendixNumber.trim(),
          effectiveDate: dto.effectiveDate,
          baseSalary: dto.baseSalary ?? null,
          insuranceSalary: dto.insuranceSalary ?? null,
          allowances: dto.allowances ?? null,
          endDate: dto.endDate ?? null,
          documentId: dto.documentId ?? null,
          note: dto.note?.trim() || null,
          createdBy: actorId,
        }),
      );
      return contract;
    });
    return (await this.withAppendices([saved], toGmt7DateString(new Date())))[0];
  }

  async terminate(organizationId: string, id: string, dto: TerminateContractDto, manager: EntityManager = this.dataSource.manager): Promise<LaborContract> {
    const contract = await this.findOrFail(manager, organizationId, id);
    if (contract.status !== 'ACTIVE') throw new ConflictException({ message: 'Hợp đồng đã chấm dứt', errorCode: ERROR_CODES.CONTRACT_NOT_ACTIVE });
    if (dto.terminatedOn < contract.startDate) throw invalidTerm('Ngày chấm dứt phải từ ngày bắt đầu hợp đồng');
    contract.status = 'TERMINATED';
    contract.terminatedOn = dto.terminatedOn;
    contract.terminationReason = dto.reason.trim();
    return manager.save(contract);
  }

  /** 08:00 hang ngay (GMT+7): nhac hop dong sap het han cho nhan vien va nguoi lap hop dong, 1 lan cho moi ngay het han. */
  @Cron('0 8 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async notifyExpiring(today = toGmt7DateString(new Date())): Promise<number> {
    const limit = addDays(today, EXPIRY_NOTICE_DAYS);
    const contracts = await this.dataSource.getRepository(LaborContract).find({ where: { status: 'ACTIVE' } });
    const appendices = contracts.length ? await this.dataSource.getRepository(ContractAppendix).find({ where: { contractId: In(contracts.map((c) => c.id)), endDate: Not(IsNull()) } }) : [];
    let sent = 0;
    for (const contract of contracts) {
      const end = effectiveEndDate(contract, appendices.filter((appendix) => appendix.contractId === contract.id));
      if (!end || end < today || end > limit || contract.expiryNotifiedFor === end) continue;
      await this.dataSource.transaction(async (manager) => {
        const daysLeft = daysInclusive(today, end) - 1;
        for (const recipient of new Set([contract.userId, contract.createdBy])) {
          await this.outboxService.record(manager, {
            eventType: EVENT_TYPES.CONTRACT_EXPIRING,
            organizationId: contract.organizationId,
            producer: PRODUCER,
            payload: { contractId: contract.id, contractNumber: contract.contractNumber, userId: recipient, employeeUserId: contract.userId, endDate: end, daysLeft },
          });
        }
        await manager.update(LaborContract, { id: contract.id }, { expiryNotifiedFor: end });
      });
      sent++;
    }
    if (sent) this.logger.log(`Da nhac ${sent} hop dong sap het han`);
    return sent;
  }

  private async findOrFail(manager: EntityManager, organizationId: string, id: string): Promise<LaborContract> {
    const contract = await manager.findOne(LaborContract, { where: { id, organizationId } });
    if (!contract) throw notFound();
    return contract;
  }

  private assertUniqueAllowances(allowances: { code: string }[]): void {
    const codes = allowances.map((allowance) => allowance.code);
    if (new Set(codes).size !== codes.length) throw invalidTerm('Mã phụ cấp bị trùng trong cùng hợp đồng');
  }

  /** 1 nhan vien chi co 1 hop dong hieu luc tai 1 thoi diem. */
  private async assertNoOverlap(manager: EntityManager, organizationId: string, userId: string, start: string, end: string | null, exceptId: string | null): Promise<void> {
    const others = (await manager.find(LaborContract, { where: { organizationId, userId } })).filter((contract) => contract.id !== exceptId);
    if (!others.length) return;
    const appendices = await manager.find(ContractAppendix, { where: { contractId: In(others.map((c) => c.id)) } });
    for (const other of others) {
      const otherEnd = effectiveEndDate(other, appendices.filter((appendix) => appendix.contractId === other.id));
      if (other.startDate <= (end ?? '9999-12-31') && (otherEnd ?? '9999-12-31') >= start) {
        throw new ConflictException({ message: `Trùng thời gian với hợp đồng ${other.contractNumber}`, errorCode: ERROR_CODES.CONTRACT_OVERLAP });
      }
    }
  }

  private async withAppendices(contracts: LaborContract[], today: string): Promise<ContractView[]> {
    if (!contracts.length) return [];
    const appendices = await this.dataSource.getRepository(ContractAppendix).find({
      where: { contractId: In(contracts.map((contract) => contract.id)) },
      order: { effectiveDate: 'ASC', createdAt: 'ASC' },
    });
    return contracts.map((contract) => {
      const own = appendices.filter((appendix) => appendix.contractId === contract.id);
      return Object.assign(contract, {
        appendices: own,
        effectiveEndDate: effectiveEndDate(contract, own),
        state: contractState(contract, own, today),
        currentTerms: resolveContractTerms(contract, own, today),
      });
    });
  }
}
