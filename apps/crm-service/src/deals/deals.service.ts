import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { TrashService, restoreRows } from '@app/common-guard';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, FindOptionsWhere, In, Repository } from 'typeorm';
import {
  DealCreatedPayload,
  DealUpdatedPayload,
  DealDeletedPayload,
  DealStage,
  DealStageChangedPayload,
  EntityRestoredPayload,
  ERROR_CODES,
  EVENT_TYPES,
  PaginatedResponse,
  PERMISSIONS,
  paginate,
} from '@app/common-dto';
import { Customer } from '../entities/customer.entity';
import { Deal } from '../entities/deal.entity';
import { OutboxService } from '../outbox/outbox.service';
// 26/10/2026: pham vi xem 3 cap (Org Admin/Manager theo phong ban/Employee) - xem scopedWhere().
import { ScopeCaller, resolveScopeUserIds } from '../user-directory/user-directory';
import { CreateDealDto } from './dto/create-deal.dto';
import { UpdateDealDto } from './dto/update-deal.dto';
import { ChangeDealPipelineDto, UpdateDealStageDto } from './dto/update-deal-stage.dto';
import { DealForecastQueryDto, DealQueryDto } from './dto/deal-query.dto';
import { PipelinesService } from '../pipelines/pipelines.service';
import { canMoveDeal, legacyStageOf, weightedValue } from '../pipelines/pipeline-rules';
import { PipelineStage } from '../entities/pipeline-stage.entity';

const PRODUCER = 'crm-service';

@Injectable()
export class DealsService implements OnModuleInit {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Deal) private readonly dealRepo: Repository<Deal>,
    @InjectRepository(Customer) private readonly customerRepo: Repository<Customer>,
    private readonly outboxService: OutboxService,
    private readonly pipelinesService: PipelinesService,
    private readonly trashService: TrashService,
  ) {}

  /**
   * 10/12/2026: khoi phuc deal tu thung rac - khach hang phai con (FK); giai doan cu da bi xoa thi ve giai doan dau cua
   * quy trinh (hoac quy trinh mac dinh).
   */
  onModuleInit(): void {
    this.trashService.register('deal', {
      restore: async (manager, item, actorId) => {
        const deal = (item.snapshot as { deal: Deal }).deal;
        const stage = deal.stageId ? await this.pipelinesService.findStage(manager, item.organizationId, deal.stageId) : null;
        if (!stage) {
          const first = await this.pipelinesService.firstOpenStage(manager, item.organizationId, deal.pipelineId ?? undefined).catch(() => this.pipelinesService.firstOpenStage(manager, item.organizationId));
          Object.assign(deal, { pipelineId: first.pipelineId, stageId: first.id, stage: legacyStageOf(first), closedAt: null });
        }
        await restoreRows(manager, Deal, [deal]);
        const payload: EntityRestoredPayload = { entityId: deal.id, actorId, title: deal.title };
        await this.outboxService.record(manager, { eventType: EVENT_TYPES.DEAL_RESTORED, organizationId: item.organizationId, producer: PRODUCER, payload: payload as unknown as Record<string, unknown> });
      },
    });
  }

  /**
   * 26/10/2026: truoc ngay nay MOI nguoi co DEAL_VIEW (ke ca Employee) doc duoc TOAN BO deal cua to
   * chuc (khong co loc nao) - lech han voi Customer (Employee chi thay khach cua minh). Nay ap pham vi
   * 3 cap: Org Admin thay tat ca; Manager thay deal do chinh minh/thanh vien phong ban phu trach HOAC
   * thuoc khach hang do ho phu trach; Employee chi deal cua minh hoac cua khach hang minh phu trach.
   * `caller` tuy chon (goi noi bo/test cu khong truyen = chi loc to chuc).
   */
  async findAll(organizationId: string, query: DealQueryDto, caller?: ScopeCaller): Promise<PaginatedResponse<Deal>> {
    await this.pipelinesService.ensureDefault(organizationId);
    const filter: FindOptionsWhere<Deal> = {};
    if (query.customerId) filter.customerId = query.customerId;
    if (query.stage) filter.stage = query.stage;
    // 10/12/2026: loc theo quy trinh/giai doan tu cau hinh; tra kem giai doan (ten, loai, xac suat).
    if (query.pipelineId) filter.pipelineId = query.pipelineId;
    if (query.stageId) filter.stageId = query.stageId;
    const clauses = (await this.scopedWhere(organizationId, caller)).map((clause) => ({ ...clause, ...filter }));

    const [data, total] = await this.dealRepo.findAndCount({
      where: clauses.length === 1 ? clauses[0] : clauses,
      relations: { pipelineStage: true },
      order: { createdAt: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return paginate(data, total, query.page, query.limit);
  }

  async findById(organizationId: string, id: string, caller?: ScopeCaller): Promise<Deal> {
    return this.findDealOrFail(organizationId, id, caller);
  }

  /**
   * Tao deal moi cho 1 khach hang. QUAN TRONG (mirror TasksService.create(), Technical_Spec.md
   * muc 6): phai xac minh dto.customerId thuoc dung organizationId cua nguoi goi truoc khi tao
   * Deal, neu khong 1 to chuc co the tao Deal gan vao Customer cua to chuc KHAC chi bang cach
   * doan UUID. Kiem tra nay chay BEN TRONG cung transaction voi viec tao Deal + ghi Outbox.
   *
   * 26/10/2026: `caller` (tuy chon) - khach hang phai nam trong pham vi xem khach hang cua nguoi goi
   * (cung quy tac CustomersService, quyen cap Manager CUSTOMER_CREATE): khong them deal vao khach
   * hang minh khong duoc xem.
   */
  async create(organizationId: string, actorId: string, dto: CreateDealDto, caller?: ScopeCaller): Promise<Deal> {
    const ownerIds = caller
      ? await resolveScopeUserIds(this.dataSource, organizationId, caller)
      : null;
    await this.pipelinesService.ensureDefault(organizationId);
    return this.dataSource.transaction(async (manager) => {
      const customer = await manager.findOne(Customer, {
        where: { id: dto.customerId, organizationId, ...(ownerIds ? { ownerUserId: In(ownerIds) } : {}) },
      });
      if (!customer) {
        throw new NotFoundException({
          message: 'Khong tim thay khach hang trong to chuc cua ban',
          errorCode: ERROR_CODES.CUSTOMER_NOT_FOUND_IN_ORG,
        });
      }

      // 10/12/2026: giai doan ban dau - giai doan chi dinh (dang theo, quy trinh dang bat) hoac giai doan dau cua quy
      // trinh chon/mac dinh.
      const stage = dto.stageId ? await this.openStageOrFail(manager, organizationId, dto.stageId, dto.pipelineId) : await this.pipelinesService.firstOpenStage(manager, organizationId, dto.pipelineId);
      const deal = await manager.save(
        manager.create(Deal, {
          organizationId,
          customerId: dto.customerId,
          title: dto.title,
          value: dto.value ?? 0,
          stage: legacyStageOf(stage),
          pipelineId: stage.pipelineId,
          stageId: stage.id,
          expectedCloseDate: dto.expectedCloseDate ? new Date(dto.expectedCloseDate) : null,
          ownerUserId: actorId,
        }),
      );
      deal.pipelineStage = stage;

      const payload: DealCreatedPayload = {
        dealId: deal.id,
        customerId: deal.customerId,
        title: deal.title,
        actorId,
        pipelineId: stage.pipelineId,
        stageId: stage.id,
        value: deal.value,
        probability: stage.probability,
        expectedCloseDate: deal.expectedCloseDate ? deal.expectedCloseDate.toISOString() : null,
      };
      await this.outboxService.record(manager, {
        eventType: EVENT_TYPES.DEAL_CREATED,
        organizationId,
        producer: PRODUCER,
        payload: payload as unknown as Record<string, unknown>,
      });

      return deal;
    });
  }

  // 26/10/2026: `caller` (tuy chon) - chi sua deal nam trong pham vi xem (truoc day sua duoc deal bat ky
  // cua to chuc neu biet UUID). Quyen DEAL_UPDATE giu nguyen.
  // 11/12/2026: ghi them DEAL_UPDATED qua Outbox (cung giao dich) - du bao pipeline theo gia tri/ngay chot moi.
  async update(organizationId: string, id: string, dto: UpdateDealDto, caller?: ScopeCaller): Promise<Deal> {
    const deal = await this.findDealOrFail(organizationId, id, caller);

    if (dto.title !== undefined) deal.title = dto.title;
    if (dto.value !== undefined) deal.value = dto.value;
    if (dto.expectedCloseDate !== undefined) {
      deal.expectedCloseDate = dto.expectedCloseDate ? new Date(dto.expectedCloseDate) : null;
    }
    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(deal);
      const payload: DealUpdatedPayload = {
        dealId: saved.id,
        customerId: saved.customerId,
        actorId: caller?.userId ?? saved.ownerUserId,
        title: saved.title,
        value: Number(saved.value),
        expectedCloseDate: saved.expectedCloseDate ? saved.expectedCloseDate.toISOString() : null,
      };
      await this.outboxService.record(manager, {
        eventType: EVENT_TYPES.DEAL_UPDATED,
        organizationId,
        producer: PRODUCER,
        payload: payload as unknown as Record<string, unknown>,
      });
      return saved;
    });
  }

  /**
   * Endpoint keo-tha Kanban pipeline ban hang (Wireframe.md muc 12). Phat EVENT_TYPES.DEAL_STAGE_CHANGED qua Outbox trong
   * CUNG transaction voi thay doi giai doan; doc lai deal voi pessimistic write lock roi moi kiem tra, tranh 2 request
   * doi giai doan dong thoi cung "vuot qua" kiem tra tren snapshot cu.
   * 10/12/2026: giai doan tu cau hinh - chuyen trong cung quy trinh, deal da Thang/Thua thi dung; nhan ca `stage` cu.
   */
  async updateStage(
    organizationId: string,
    id: string,
    actorId: string,
    dto: UpdateDealStageDto,
    // 26/10/2026: xem update() o tren.
    caller?: ScopeCaller,
  ): Promise<Deal> {
    await this.findDealOrFail(organizationId, id, caller);
    return this.dataSource.transaction(async (manager) => {
      const deal = await manager.findOneOrFail(Deal, { where: { id, organizationId }, lock: { mode: 'pessimistic_write' } });
      const from = deal.stageId ? await this.pipelinesService.findStage(manager, organizationId, deal.stageId) : null;
      if (!from) throw this.transitionError(deal.stage, dto.stageId ?? dto.stage ?? '');
      const to = dto.stageId
        ? await this.pipelinesService.findStage(manager, organizationId, dto.stageId)
        : await manager.findOne(PipelineStage, {
            where: dto.stage === DealStage.WON || dto.stage === DealStage.LOST ? { organizationId, pipelineId: from.pipelineId, kind: dto.stage } : { organizationId, pipelineId: from.pipelineId, legacyStage: dto.stage },
          });
      if (!to || !canMoveDeal(from, to)) throw this.transitionError(from.name, to?.name ?? dto.stageId ?? dto.stage ?? '');
      return this.applyStage(manager, organizationId, actorId, deal, from, to);
    });
  }

  /** 10/12/2026: doi deal dang theo sang quy trinh khac (giai doan chi dinh hoac giai doan dau cua quy trinh do). */
  async changePipeline(organizationId: string, id: string, actorId: string, dto: ChangeDealPipelineDto, caller?: ScopeCaller): Promise<Deal> {
    await this.findDealOrFail(organizationId, id, caller);
    return this.dataSource.transaction(async (manager) => {
      const deal = await manager.findOneOrFail(Deal, { where: { id, organizationId }, lock: { mode: 'pessimistic_write' } });
      const from = deal.stageId ? await this.pipelinesService.findStage(manager, organizationId, deal.stageId) : null;
      if (!from || from.kind !== 'OPEN') throw this.transitionError(from?.name ?? deal.stage, dto.pipelineId);
      if (from.pipelineId === dto.pipelineId) return Object.assign(deal, { pipelineStage: from });
      const to = dto.stageId ? await this.openStageOrFail(manager, organizationId, dto.stageId, dto.pipelineId) : await this.pipelinesService.firstOpenStage(manager, organizationId, dto.pipelineId);
      return this.applyStage(manager, organizationId, actorId, deal, from, to);
    });
  }

  /**
   * 10/12/2026: du bao doanh thu theo pipeline - deal dang theo trong pham vi xem, gia tri x xac suat chot cua giai
   * doan; gom theo giai doan va theo thang du kien chot (chua co ngay du kien thi vao nhom "chua hen").
   */
  async forecast(organizationId: string, query: DealForecastQueryDto, caller?: ScopeCaller) {
    await this.pipelinesService.ensureDefault(organizationId);
    const clauses = (await this.scopedWhere(organizationId, caller)).map((clause) => ({ ...clause, ...(query.pipelineId ? { pipelineId: query.pipelineId } : {}) }));
    const deals = (await this.dealRepo.find({ where: clauses.length === 1 ? clauses[0] : clauses, relations: { pipelineStage: true } })).filter(
      (deal) => deal.pipelineStage?.kind === 'OPEN',
    );
    const rows = deals.map((deal) => ({ deal, stage: deal.pipelineStage as PipelineStage, value: Number(deal.value), probability: (deal.pipelineStage as PipelineStage).probability }));
    const byStage = new Map<string, { stageId: string; name: string; probability: number; sortOrder: number; count: number; total: number; weighted: number }>();
    const byMonth = new Map<string, { month: string | null; count: number; total: number; weighted: number }>();
    for (const row of rows) {
      const stage = byStage.get(row.stage.id) ?? { stageId: row.stage.id, name: row.stage.name, probability: row.probability, sortOrder: row.stage.sortOrder, count: 0, total: 0, weighted: 0 };
      stage.count += 1;
      stage.total += row.value;
      stage.weighted += (row.value * row.probability) / 100;
      byStage.set(row.stage.id, stage);
      const month = row.deal.expectedCloseDate ? new Date(new Date(row.deal.expectedCloseDate).getTime() + 7 * 3_600_000).toISOString().slice(0, 7) : null;
      const bucket = byMonth.get(month ?? '') ?? { month, count: 0, total: 0, weighted: 0 };
      bucket.count += 1;
      bucket.total += row.value;
      bucket.weighted += (row.value * row.probability) / 100;
      byMonth.set(month ?? '', bucket);
    }
    const round = <T extends { total: number; weighted: number }>(item: T): T => ({ ...item, total: Math.round(item.total), weighted: Math.round(item.weighted) });
    return {
      pipelineId: query.pipelineId ?? null,
      openDeals: rows.length,
      ...weightedValue(rows),
      // Thu tu giai doan trong quy trinh (dang theo deu co sortOrder < 900).
      byStage: [...byStage.values()].sort((a, b) => a.sortOrder - b.sortOrder).map(({ sortOrder: _sortOrder, ...rest }) => round(rest)),
      byMonth: [...byMonth.values()].sort((a, b) => (a.month ?? '9999').localeCompare(b.month ?? '9999')).map(round),
    };
  }

  /** 10/12/2026: ap giai doan moi + su kien DEAL_STAGE_CHANGED (kem thong tin quy trinh) trong giao dich dang mo. */
  private async applyStage(manager: EntityManager, organizationId: string, actorId: string, deal: Deal, from: PipelineStage, to: PipelineStage): Promise<Deal> {
    const fromStage = deal.stage;
    deal.pipelineId = to.pipelineId;
    deal.stageId = to.id;
    deal.stage = legacyStageOf(to);
    if (to.kind !== 'OPEN') deal.closedAt = new Date();
    const updated = await manager.save(deal);
    updated.pipelineStage = to;

    const payload: DealStageChangedPayload = {
      dealId: updated.id,
      customerId: updated.customerId,
      fromStage,
      toStage: updated.stage,
      actorId,
      // 10/12/2026: accounting-service lap hoa don nhap khi deal WON.
      title: updated.title,
      value: updated.value,
      pipelineId: to.pipelineId,
      fromStageId: from.id,
      toStageId: to.id,
      toStageName: to.name,
      probability: to.probability,
      outcome: to.kind,
      expectedCloseDate: updated.expectedCloseDate ? new Date(updated.expectedCloseDate).toISOString() : null,
    };
    await this.outboxService.record(manager, {
      eventType: EVENT_TYPES.DEAL_STAGE_CHANGED,
      organizationId,
      producer: PRODUCER,
      payload: payload as unknown as Record<string, unknown>,
    });
    return updated;
  }

  private async openStageOrFail(manager: EntityManager, organizationId: string, stageId: string, pipelineId?: string): Promise<PipelineStage> {
    const stage = await this.pipelinesService.findStage(manager, organizationId, stageId);
    if (!stage || (pipelineId && stage.pipelineId !== pipelineId)) {
      throw new NotFoundException({ message: 'Không tìm thấy giai đoạn trong quy trình', errorCode: ERROR_CODES.PIPELINE_STAGE_NOT_FOUND });
    }
    if (stage.kind !== 'OPEN') throw this.transitionError('', stage.name);
    if (!(await this.pipelinesService.isPipelineActive(manager, organizationId, stage.pipelineId))) {
      throw new BadRequestException({ message: 'Quy trình bán hàng đang tắt', errorCode: ERROR_CODES.PIPELINE_INACTIVE });
    }
    return stage;
  }

  private transitionError(from: string, to: string): BadRequestException {
    return new BadRequestException({
      message: `Khong the chuyen giai doan deal tu ${from} sang ${to}`,
      errorCode: ERROR_CODES.DEAL_STAGE_TRANSITION_INVALID,
      errorParams: { from, to },
    });
  }

  /**
   * Xoa idempotent + pessimistic write lock - mirror CHINH XAC TasksService.remove()
   * (apps/project-task-service, tranh double-emit DEAL_DELETED khi 2 request xoa dong thoi).
   */
  // 26/10/2026: xem update() o tren - Manager chi xoa deal trong pham vi phong ban.
  async remove(organizationId: string, actorId: string, id: string, caller?: ScopeCaller): Promise<void> {
    await this.findDealOrFail(organizationId, id, caller);

    await this.dataSource.transaction(async (manager) => {
      const deal = await manager.findOne(Deal, {
        where: { id, organizationId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!deal) return;

      // 10/12/2026: chup vao thung rac truoc khi xoa (khoi phuc duoc trong thoi han giu).
      await this.trashService.record(manager, { organizationId, entityType: 'deal', entityId: deal.id, title: deal.title, snapshot: { deal }, deletedBy: actorId });
      await manager.remove(deal);

      // 11/12/2026: dung `id` cua tham so - manager.remove() cua TypeORM dat lai khoa chinh cua entity thanh undefined, payload mat id.
      const payload: DealDeletedPayload = { dealId: id, customerId: deal.customerId, actorId };
      await this.outboxService.record(manager, {
        eventType: EVENT_TYPES.DEAL_DELETED,
        organizationId,
        producer: PRODUCER,
        payload: payload as unknown as Record<string, unknown>,
      });
    });
  }

  // 26/10/2026: them `caller` - ban ghi ngoai pham vi tra CUNG NotFoundException voi "khong ton tai".
  private async findDealOrFail(organizationId: string, id: string, caller?: ScopeCaller): Promise<Deal> {
    const clauses = (await this.scopedWhere(organizationId, caller)).map((clause) => ({ ...clause, id }));
    const deal = await this.dealRepo.findOne({ where: clauses.length === 1 ? clauses[0] : clauses, relations: { pipelineStage: true } });
    if (!deal) throw new NotFoundException({ message: 'Khong tim thay deal', errorCode: ERROR_CODES.DEAL_NOT_FOUND });
    return deal;
  }

  /**
   * 26/10/2026: cac menh de OR theo pham vi - nguoi phu trach deal HOAC nguoi phu trach khach hang
   * cua deal thuoc tap nguoi dai dien (resolveScopeUserIds(), quyen cap Manager DEAL_DELETE).
   */
  private async scopedWhere(organizationId: string, caller?: ScopeCaller): Promise<FindOptionsWhere<Deal>[]> {
    if (!caller) return [{ organizationId }];
    const ownerIds = await resolveScopeUserIds(this.dataSource, organizationId, caller);
    if (!ownerIds) return [{ organizationId }];
    return [
      { organizationId, ownerUserId: In(ownerIds) },
      { organizationId, customer: { ownerUserId: In(ownerIds) } },
    ];
  }
}
