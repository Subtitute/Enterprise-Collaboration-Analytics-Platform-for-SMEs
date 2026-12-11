import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { DealStageChangedPayload, ERROR_CODES, EVENT_TYPES } from '@app/common-dto';
import { Deal } from '../entities/deal.entity';
import { PipelineStage } from '../entities/pipeline-stage.entity';
import { SalesPipeline } from '../entities/sales-pipeline.entity';
import { OutboxService } from '../outbox/outbox.service';
import { CreatePipelineDto, UpdatePipelineDto, UpdateStageDto } from './dto/pipeline.dto';
import { DEFAULT_PIPELINE_NAME, DEFAULT_STAGES, StageTemplate, legacyStageOf, newPipelineStages } from './pipeline-rules';

/** 10/12/2026: thu tu cua 2 giai doan ket thuc - luon sau moi giai doan dang theo. */
const CLOSED_ORDER = { WON: 900, LOST: 901 } as const;

export type PipelineView = SalesPipeline & { stages: Array<PipelineStage & { dealCount: number }> };

const invalid = (message: string) => new BadRequestException({ message, errorCode: ERROR_CODES.PIPELINE_INVALID, errorParams: { detail: message } });

/**
 * 10/12/2026: quy trinh ban hang tu cau hinh. Doanh nghiep chua co quy trinh nao thi tao "Ban hang" voi 6 giai doan
 * cu va gan cac deal cu vao do (theo cot `stage` cu) - chay luc khoi dong cho moi to chuc con deal chua co giai doan,
 * va lan dau moi to chuc goi API deal/quy trinh.
 */
@Injectable()
export class PipelinesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PipelinesService.name);
  private readonly ready = new Set<string>();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly outboxService: OutboxService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const rows: Array<{ organization_id: string }> = await this.dataSource.query('SELECT DISTINCT organization_id FROM deals WHERE stage_id IS NULL');
    for (const row of rows) {
      await this.ensureDefault(row.organization_id).catch((err: Error) => this.logger.warn(`Khong gan duoc quy trinh mac dinh cho ${row.organization_id}: ${err.message}`));
    }
  }

  async ensureDefault(organizationId: string): Promise<void> {
    if (this.ready.has(organizationId)) return;
    await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`crm-pipelines:${organizationId}`]);
      let pipeline = await manager.findOne(SalesPipeline, { where: { organizationId, isDefault: true } });
      if (!pipeline && !(await manager.exists(SalesPipeline, { where: { organizationId } }))) {
        pipeline = await manager.save(manager.create(SalesPipeline, { organizationId, name: DEFAULT_PIPELINE_NAME, isDefault: true, isActive: true, sortOrder: 0, description: null }));
        await this.insertStages(manager, organizationId, pipeline.id, DEFAULT_STAGES);
      }
      if (pipeline) {
        await manager.query(
          `UPDATE deals d SET pipeline_id = $2, stage_id = s.id
           FROM pipeline_stages s
           WHERE d.organization_id = $1 AND d.stage_id IS NULL AND s.pipeline_id = $2 AND s.legacy_stage = d.stage::text`,
          [organizationId, pipeline.id],
        );
      }
    });
    this.ready.add(organizationId);
  }

  async list(organizationId: string): Promise<PipelineView[]> {
    await this.ensureDefault(organizationId);
    const pipelines = await this.dataSource.getRepository(SalesPipeline).find({ where: { organizationId }, order: { sortOrder: 'ASC', createdAt: 'ASC' } });
    const stages = await this.dataSource.getRepository(PipelineStage).find({ where: { organizationId }, order: { sortOrder: 'ASC', createdAt: 'ASC' } });
    const counts: Array<{ stage_id: string; n: string }> = await this.dataSource.query(
      'SELECT stage_id, COUNT(*) AS n FROM deals WHERE organization_id = $1 AND stage_id IS NOT NULL GROUP BY stage_id',
      [organizationId],
    );
    const countOf = new Map(counts.map((row) => [row.stage_id, Number(row.n)]));
    return pipelines.map((pipeline) => ({
      ...pipeline,
      stages: stages.filter((stage) => stage.pipelineId === pipeline.id).map((stage) => ({ ...stage, dealCount: countOf.get(stage.id) ?? 0 })),
    }));
  }

  async create(organizationId: string, dto: CreatePipelineDto): Promise<PipelineView> {
    await this.ensureDefault(organizationId);
    this.assertUniqueNames(dto.stages.map((stage) => stage.name));
    const id = await this.dataSource.transaction(async (manager) => {
      const last = await manager.findOne(SalesPipeline, { where: { organizationId }, order: { sortOrder: 'DESC' } });
      const pipeline = await manager.save(
        manager.create(SalesPipeline, { organizationId, name: dto.name.trim(), description: dto.description?.trim() || null, isActive: true, isDefault: false, sortOrder: (last?.sortOrder ?? 0) + 1 }),
      );
      await this.insertStages(manager, organizationId, pipeline.id, newPipelineStages(dto.stages));
      return pipeline.id;
    });
    return this.findView(organizationId, id);
  }

  async update(organizationId: string, id: string, dto: UpdatePipelineDto): Promise<PipelineView> {
    await this.dataSource.transaction(async (manager) => {
      const pipeline = await this.pipelineOrFail(manager, organizationId, id);
      if (dto.name !== undefined) pipeline.name = dto.name.trim();
      if (dto.description !== undefined) pipeline.description = dto.description?.trim() || null;
      if (dto.isDefault === true && !pipeline.isDefault) {
        if (dto.isActive === false || (!pipeline.isActive && dto.isActive !== true)) throw invalid('Quy trình mặc định phải đang bật');
        await manager.update(SalesPipeline, { organizationId, isDefault: true }, { isDefault: false });
        pipeline.isDefault = true;
        pipeline.isActive = true;
      } else if (dto.isDefault === false && pipeline.isDefault) {
        throw invalid('Hãy chọn quy trình mặc định khác thay vì bỏ mặc định');
      }
      if (dto.isActive !== undefined) {
        if (!dto.isActive && pipeline.isDefault) throw invalid('Không thể tắt quy trình mặc định');
        pipeline.isActive = dto.isActive;
      }
      await manager.save(pipeline);
    });
    return this.findView(organizationId, id);
  }

  async remove(organizationId: string, id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const pipeline = await this.pipelineOrFail(manager, organizationId, id);
      if (pipeline.isDefault) throw invalid('Không thể xoá quy trình mặc định');
      const count = await manager.count(Deal, { where: { organizationId, pipelineId: id } });
      if (count > 0) {
        throw new ConflictException({ message: `Quy trình còn ${count} deal - chuyển deal sang quy trình khác hoặc tắt quy trình`, errorCode: ERROR_CODES.PIPELINE_HAS_DEALS, errorParams: { count } });
      }
      await manager.delete(PipelineStage, { organizationId, pipelineId: id });
      await manager.delete(SalesPipeline, { organizationId, id });
    });
  }

  async addStage(organizationId: string, pipelineId: string, input: { name: string; probability: number }): Promise<PipelineView> {
    await this.dataSource.transaction(async (manager) => {
      await this.pipelineOrFail(manager, organizationId, pipelineId);
      const stages = await manager.find(PipelineStage, { where: { organizationId, pipelineId } });
      const open = stages.filter((stage) => stage.kind === 'OPEN');
      if (open.length >= 15) throw invalid('Quy trình tối đa 15 giai đoạn đang theo');
      this.assertUniqueNames([...stages.map((stage) => stage.name), input.name]);
      const sortOrder = open.reduce((max, stage) => Math.max(max, stage.sortOrder), -1) + 1;
      await manager.save(manager.create(PipelineStage, { organizationId, pipelineId, name: input.name.trim(), kind: 'OPEN', probability: input.probability, sortOrder, legacyStage: null }));
    });
    return this.findView(organizationId, pipelineId);
  }

  async updateStage(organizationId: string, stageId: string, dto: UpdateStageDto): Promise<PipelineView> {
    const stage = await this.dataSource.transaction(async (manager) => {
      const current = await this.stageOrFail(manager, organizationId, stageId);
      if (dto.probability !== undefined && current.kind !== 'OPEN' && dto.probability !== current.probability) {
        throw invalid('Xác suất của giai đoạn Thắng (100%) và Thua (0%) là cố định');
      }
      if (dto.name !== undefined) {
        const siblings = await manager.find(PipelineStage, { where: { organizationId, pipelineId: current.pipelineId } });
        this.assertUniqueNames([...siblings.filter((other) => other.id !== current.id).map((other) => other.name), dto.name]);
        current.name = dto.name.trim();
      }
      if (dto.probability !== undefined) current.probability = dto.probability;
      return manager.save(current);
    });
    return this.findView(organizationId, stage.pipelineId);
  }

  async reorder(organizationId: string, pipelineId: string, stageIds: string[]): Promise<PipelineView> {
    await this.dataSource.transaction(async (manager) => {
      await this.pipelineOrFail(manager, organizationId, pipelineId);
      const open = await manager.find(PipelineStage, { where: { organizationId, pipelineId, kind: 'OPEN' } });
      const expected = new Set(open.map((stage) => stage.id));
      if (stageIds.length !== expected.size || stageIds.some((stageId) => !expected.has(stageId)) || new Set(stageIds).size !== stageIds.length) {
        throw invalid('Danh sách sắp xếp phải gồm đúng các giai đoạn đang theo của quy trình');
      }
      for (const [index, stageId] of stageIds.entries()) await manager.update(PipelineStage, { id: stageId, organizationId }, { sortOrder: index });
    });
    return this.findView(organizationId, pipelineId);
  }

  /** Xoa giai doan dang theo; con deal thi phai chi giai doan dich (cung quy trinh) - moi deal phat su kien doi giai doan. */
  async removeStage(organizationId: string, stageId: string, actorId: string, moveTo?: string): Promise<PipelineView> {
    const pipelineId = await this.dataSource.transaction(async (manager) => {
      const stage = await this.stageOrFail(manager, organizationId, stageId);
      if (stage.kind !== 'OPEN') throw invalid('Không thể xoá giai đoạn Thắng hoặc Thua');
      const openCount = await manager.count(PipelineStage, { where: { organizationId, pipelineId: stage.pipelineId, kind: 'OPEN' } });
      if (openCount <= 1) throw invalid('Quy trình cần ít nhất 1 giai đoạn đang theo');
      const deals = await manager.find(Deal, { where: { organizationId, stageId }, lock: { mode: 'pessimistic_write' } });
      if (deals.length > 0) {
        if (!moveTo) {
          throw new ConflictException({ message: `Giai đoạn còn ${deals.length} deal - chọn giai đoạn để chuyển sang`, errorCode: ERROR_CODES.PIPELINE_STAGE_HAS_DEALS, errorParams: { count: deals.length } });
        }
        const target = await this.stageOrFail(manager, organizationId, moveTo);
        if (target.id === stage.id || target.pipelineId !== stage.pipelineId || target.kind !== 'OPEN') throw invalid('Giai đoạn đích phải là giai đoạn đang theo khác trong cùng quy trình');
        for (const deal of deals) {
          deal.stageId = target.id;
          deal.stage = legacyStageOf(target);
          await manager.save(deal);
          const payload: DealStageChangedPayload = {
            dealId: deal.id,
            customerId: deal.customerId,
            fromStage: legacyStageOf(stage),
            toStage: deal.stage,
            actorId,
            title: deal.title,
            value: deal.value,
            pipelineId: target.pipelineId,
            fromStageId: stage.id,
            toStageId: target.id,
            toStageName: target.name,
            probability: target.probability,
            outcome: 'OPEN',
            expectedCloseDate: deal.expectedCloseDate ? new Date(deal.expectedCloseDate).toISOString() : null,
          };
          await this.outboxService.record(manager, { eventType: EVENT_TYPES.DEAL_STAGE_CHANGED, organizationId, producer: 'crm-service', payload: payload as unknown as Record<string, unknown> });
        }
      }
      await manager.delete(PipelineStage, { id: stageId, organizationId });
      return stage.pipelineId;
    });
    return this.findView(organizationId, pipelineId);
  }

  /** Dung boi DealsService: giai doan theo id (kem quy trinh) hoac null. */
  findStage(manager: EntityManager, organizationId: string, stageId: string): Promise<PipelineStage | null> {
    return manager.findOne(PipelineStage, { where: { id: stageId, organizationId } });
  }

  /** Giai doan dau tien (dang theo) cua quy trinh duoc chon, hoac cua quy trinh mac dinh. */
  async firstOpenStage(manager: EntityManager, organizationId: string, pipelineId?: string): Promise<PipelineStage> {
    const pipeline = pipelineId
      ? await this.pipelineOrFail(manager, organizationId, pipelineId)
      : await manager.findOne(SalesPipeline, { where: { organizationId, isDefault: true } });
    if (!pipeline) throw new NotFoundException({ message: 'Không tìm thấy quy trình bán hàng', errorCode: ERROR_CODES.PIPELINE_NOT_FOUND });
    if (!pipeline.isActive) throw new BadRequestException({ message: 'Quy trình bán hàng đang tắt', errorCode: ERROR_CODES.PIPELINE_INACTIVE });
    const stage = await manager.findOne(PipelineStage, { where: { organizationId, pipelineId: pipeline.id, kind: 'OPEN' }, order: { sortOrder: 'ASC' } });
    if (!stage) throw invalid('Quy trình chưa có giai đoạn đang theo');
    return stage;
  }

  async isPipelineActive(manager: EntityManager, organizationId: string, pipelineId: string): Promise<boolean> {
    const pipeline = await manager.findOne(SalesPipeline, { where: { id: pipelineId, organizationId } });
    return !!pipeline?.isActive;
  }

  async stagesById(organizationId: string, ids: string[]): Promise<Map<string, PipelineStage>> {
    if (ids.length === 0) return new Map();
    const stages = await this.dataSource.getRepository(PipelineStage).find({ where: { organizationId, id: In(ids) } });
    return new Map(stages.map((stage) => [stage.id, stage]));
  }

  private async insertStages(manager: EntityManager, organizationId: string, pipelineId: string, templates: StageTemplate[]): Promise<void> {
    let open = 0;
    await manager.save(
      templates.map((template) =>
        manager.create(PipelineStage, { organizationId, pipelineId, ...template, sortOrder: template.kind === 'OPEN' ? open++ : CLOSED_ORDER[template.kind] }),
      ),
    );
  }

  private assertUniqueNames(names: string[]): void {
    const normalized = names.map((name) => name.trim().toLowerCase());
    if (normalized.some((name) => !name)) throw invalid('Tên giai đoạn không được để trống');
    if (new Set(normalized).size !== normalized.length) throw invalid('Tên giai đoạn trong một quy trình không được trùng nhau');
  }

  private async findView(organizationId: string, id: string): Promise<PipelineView> {
    const view = (await this.list(organizationId)).find((pipeline) => pipeline.id === id);
    if (!view) throw new NotFoundException({ message: 'Không tìm thấy quy trình bán hàng', errorCode: ERROR_CODES.PIPELINE_NOT_FOUND });
    return view;
  }

  private async pipelineOrFail(manager: EntityManager, organizationId: string, id: string): Promise<SalesPipeline> {
    const pipeline = await manager.findOne(SalesPipeline, { where: { id, organizationId } });
    if (!pipeline) throw new NotFoundException({ message: 'Không tìm thấy quy trình bán hàng', errorCode: ERROR_CODES.PIPELINE_NOT_FOUND });
    return pipeline;
  }

  private async stageOrFail(manager: EntityManager, organizationId: string, id: string): Promise<PipelineStage> {
    const stage = await manager.findOne(PipelineStage, { where: { id, organizationId } });
    if (!stage) throw new NotFoundException({ message: 'Không tìm thấy giai đoạn', errorCode: ERROR_CODES.PIPELINE_STAGE_NOT_FOUND });
    return stage;
  }
}
