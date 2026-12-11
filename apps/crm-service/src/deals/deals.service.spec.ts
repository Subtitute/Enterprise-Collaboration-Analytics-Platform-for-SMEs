import { BadRequestException, NotFoundException } from '@nestjs/common';
// 26/10/2026: them In/PERMISSIONS cho test pham vi xem deal (cuoi file).
import { In } from 'typeorm';
import { DealStage, EVENT_TYPES, PERMISSIONS } from '@app/common-dto';
import { DealsService } from './deals.service';
import { UpdateDealStageDto } from './dto/update-deal-stage.dto';

/**
 * Unit test cho DealsService.
 * 10/12/2026: giai doan theo quy trinh tu cau hinh (PipelinesService duoc mock) - chuyen giai doan, gia tri cu,
 * doi quy trinh, du bao doanh thu theo xac suat.
 */
const STAGES = {
  new: { id: 'st-new', organizationId: 'org-1', pipelineId: 'p1', name: 'Mới', kind: 'OPEN', probability: 10, legacyStage: DealStage.NEW, sortOrder: 0 },
  neg: { id: 'st-neg', organizationId: 'org-1', pipelineId: 'p1', name: 'Đàm phán', kind: 'OPEN', probability: 75, legacyStage: DealStage.NEGOTIATION, sortOrder: 3 },
  won: { id: 'st-won', organizationId: 'org-1', pipelineId: 'p1', name: 'Thắng', kind: 'WON', probability: 100, legacyStage: DealStage.WON, sortOrder: 900 },
  lost: { id: 'st-lost', organizationId: 'org-1', pipelineId: 'p1', name: 'Thua', kind: 'LOST', probability: 0, legacyStage: DealStage.LOST, sortOrder: 901 },
  other: { id: 'st-x', organizationId: 'org-1', pipelineId: 'p2', name: 'Khảo sát', kind: 'OPEN', probability: 20, legacyStage: null, sortOrder: 0 },
} as const;
const byId = new Map<string, any>(Object.values(STAGES).map((stage) => [stage.id, stage]));

function pipelinesMock() {
  return {
    ensureDefault: jest.fn().mockResolvedValue(undefined),
    findStage: jest.fn(async (_m: unknown, _org: string, id: string) => byId.get(id) ?? null),
    firstOpenStage: jest.fn(async (_m: unknown, _org: string, pipelineId?: string) => (pipelineId === 'p2' ? STAGES.other : STAGES.new)),
    isPipelineActive: jest.fn().mockResolvedValue(true),
  };
}

// 10/12/2026: thung rac (TrashService) duoc mock.
const trashMock = () => ({ record: jest.fn().mockResolvedValue(undefined), register: jest.fn() });

describe('DealsService', () => {
  const organizationId = 'org-1';
  const dealId = 'deal-1';
  const actorId = 'actor-1';

  describe('updateStage - khoa dong + kiem tra lai trong giao dich (mirror TasksService.updateStatus)', () => {
    function createService(lockedStageId: string) {
      const lockedDeal = { id: dealId, organizationId, stage: byId.get(lockedStageId).legacyStage, stageId: lockedStageId, pipelineId: 'p1', customerId: 'cust-1', title: 'Deal', value: 1000 };
      const managerMock = {
        findOneOrFail: jest.fn().mockResolvedValue(lockedDeal),
        // Doi gia tri cu sang giai doan cung quy trinh.
        findOne: jest.fn(async (_entity: unknown, { where }: any) =>
          Object.values(STAGES).find((stage) => stage.pipelineId === where.pipelineId && (where.kind ? stage.kind === where.kind : stage.legacyStage === where.legacyStage)) ?? null,
        ),
        save: jest.fn().mockImplementation((entity) => Promise.resolve(entity)),
      };
      const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue({ ...lockedDeal }) };
      const outboxServiceMock = { record: jest.fn().mockResolvedValue(undefined) };
      const service = new DealsService(dataSourceMock as any, dealRepoMock as any, {} as any, outboxServiceMock as any, pipelinesMock() as any, trashMock() as any);
      return { service, managerMock, outboxServiceMock };
    }

    it('deal vua bi chot (Thua) trong luc keo: tu choi, khong luu', async () => {
      const { service, managerMock } = createService('st-lost');
      const dto: UpdateDealStageDto = { stage: DealStage.WON };
      await expect(service.updateStage(organizationId, dealId, actorId, dto)).rejects.toThrow(BadRequestException);
      expect(managerMock.findOneOrFail).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ lock: { mode: 'pessimistic_write' } }));
      expect(managerMock.save).not.toHaveBeenCalled();
    });

    it('gia tri cu WON -> giai doan Thang cua quy trinh: gan closedAt, su kien kem giai doan moi', async () => {
      const { service, managerMock, outboxServiceMock } = createService('st-neg');
      const updated = await service.updateStage(organizationId, dealId, actorId, { stage: DealStage.WON });
      expect(updated).toMatchObject({ stage: DealStage.WON, stageId: 'st-won' });
      expect((updated as any).closedAt).toBeInstanceOf(Date);
      expect(outboxServiceMock.record).toHaveBeenCalledWith(
        managerMock,
        expect.objectContaining({
          eventType: EVENT_TYPES.DEAL_STAGE_CHANGED,
          payload: expect.objectContaining({ dealId, fromStage: DealStage.NEGOTIATION, toStage: DealStage.WON, toStageId: 'st-won', outcome: 'WON', probability: 100, pipelineId: 'p1' }),
        }),
      );
    });

    it('chuyen theo stageId trong cung quy trinh: khong chot, gia tri cu theo giai doan', async () => {
      const { service } = createService('st-new');
      const updated = await service.updateStage(organizationId, dealId, actorId, { stageId: 'st-neg' });
      expect(updated).toMatchObject({ stage: DealStage.NEGOTIATION, stageId: 'st-neg' });
      expect((updated as any).closedAt).toBeUndefined();
    });

    it('giai doan cua quy trinh khac: tu choi', async () => {
      const { service, managerMock } = createService('st-new');
      await expect(service.updateStage(organizationId, dealId, actorId, { stageId: 'st-x' })).rejects.toThrow(BadRequestException);
      expect(managerMock.save).not.toHaveBeenCalled();
    });

    it('doi quy trinh: deal dang theo sang giai doan dau cua quy trinh moi', async () => {
      const { service, outboxServiceMock } = createService('st-neg');
      const updated = await service.changePipeline(organizationId, dealId, actorId, { pipelineId: 'p2' });
      expect(updated).toMatchObject({ pipelineId: 'p2', stageId: 'st-x' });
      expect(outboxServiceMock.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ payload: expect.objectContaining({ pipelineId: 'p2', outcome: 'OPEN' }) }));
    });
  });

  describe('create - xac minh customerId thuoc dung organizationId truoc khi tao Deal', () => {
    it('tu choi voi NotFoundException neu khong tim thay khach hang trong to chuc goi', async () => {
      const managerMock = { findOne: jest.fn().mockResolvedValue(null) };
      const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };

      const service = new DealsService(dataSourceMock as any, {} as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await expect(
        service.create(organizationId, actorId, { customerId: 'cust-other-org', title: 'Deal moi' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('tao deal: giai doan dau cua quy trinh mac dinh, ownerUserId = actorId, ghi outbox DEAL_CREATED kem xac suat', async () => {
      const customer = { id: 'cust-1', organizationId };
      const managerMock = {
        findOne: jest.fn().mockResolvedValue(customer),
        create: jest.fn().mockImplementation((_entity: unknown, data: unknown) => data),
        save: jest.fn().mockImplementation((entity: any) => Promise.resolve({ id: 'deal-new', ...entity })),
      };
      const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };
      const outboxServiceMock = { record: jest.fn().mockResolvedValue(undefined) };

      const service = new DealsService(dataSourceMock as any, {} as any, {} as any, outboxServiceMock as any, pipelinesMock() as any, trashMock() as any);

      const result = await service.create(organizationId, actorId, { customerId: 'cust-1', title: 'Deal moi' });

      expect(result).toMatchObject({ id: 'deal-new', stage: DealStage.NEW, stageId: 'st-new', pipelineId: 'p1', ownerUserId: actorId, value: 0 });
      expect(managerMock.findOne).toHaveBeenCalledWith(expect.anything(), {
        where: { id: 'cust-1', organizationId },
      });
      expect(outboxServiceMock.record).toHaveBeenCalledWith(
        managerMock,
        expect.objectContaining({
          eventType: EVENT_TYPES.DEAL_CREATED,
          organizationId,
          payload: expect.objectContaining({ dealId: 'deal-new', customerId: 'cust-1', title: 'Deal moi', actorId, stageId: 'st-new', probability: 10 }),
        }),
      );
    });
  });

  // 10/12/2026: du bao doanh thu theo pipeline.
  describe('forecast', () => {
    it('chi tinh deal dang theo; gia tri x xac suat, gom theo giai doan va thang du kien chot', async () => {
      const deals = [
        { value: 100_000_000, pipelineStage: STAGES.neg, expectedCloseDate: new Date('2026-12-20T03:00:00Z') },
        { value: 40_000_000, pipelineStage: STAGES.new, expectedCloseDate: null },
        { value: 999_000_000, pipelineStage: STAGES.won, expectedCloseDate: null },
      ];
      const dealRepoMock = { find: jest.fn().mockResolvedValue(deals) };
      const service = new DealsService({} as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);
      const result = await service.forecast(organizationId, {});
      expect(result).toMatchObject({ openDeals: 2, total: 140_000_000, weighted: 79_000_000 });
      expect(result.byStage).toEqual(expect.arrayContaining([expect.objectContaining({ stageId: 'st-neg', count: 1, weighted: 75_000_000 })]));
      expect(result.byMonth).toEqual([
        { month: '2026-12', count: 1, total: 100_000_000, weighted: 75_000_000 },
        { month: null, count: 1, total: 40_000_000, weighted: 4_000_000 },
      ]);
    });
  });

  describe('findAll - tenant scoping + loc tuy chon theo customerId/stage', () => {
    it('luon gioi han theo organizationId, ap dung filter customerId/stage khi duoc cung cap, tinh dung skip/take theo trang', async () => {
      const dealRepoMock = { findAndCount: jest.fn().mockResolvedValue([[], 0]) };
      const service = new DealsService({} as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await service.findAll(organizationId, {
        page: 2,
        limit: 10,
        customerId: 'cust-1',
        stage: DealStage.NEW,
      } as any);

      expect(dealRepoMock.findAndCount).toHaveBeenCalledWith({
        where: { organizationId, customerId: 'cust-1', stage: DealStage.NEW },
        relations: { pipelineStage: true },
        order: { createdAt: 'DESC' },
        skip: 10,
        take: 10,
      });
    });

    it('khong ap dung filter customerId/stage khi query khong cung cap', async () => {
      const dealRepoMock = { findAndCount: jest.fn().mockResolvedValue([[], 0]) };
      const service = new DealsService({} as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await service.findAll(organizationId, { page: 1, limit: 20 } as any);

      expect(dealRepoMock.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: { organizationId } }),
      );
    });
  });

  describe('findById - tenant scoping qua findDealOrFail', () => {
    it('nem NotFoundException (DEAL_NOT_FOUND) neu deal khong ton tai hoac thuoc to chuc khac', async () => {
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(null) };
      const service = new DealsService({} as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await expect(service.findById(organizationId, dealId)).rejects.toThrow(NotFoundException);
      expect(dealRepoMock.findOne).toHaveBeenCalledWith({ where: { id: dealId, organizationId }, relations: { pipelineStage: true } });
    });

    it('tra ve deal khi tim thay dung trong to chuc goi', async () => {
      const deal = { id: dealId, organizationId, stage: DealStage.NEW };
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(deal) };
      const service = new DealsService({} as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await expect(service.findById(organizationId, dealId)).resolves.toBe(deal);
    });
  });

  describe('update - tenant scoping + cap nhat tung phan', () => {
    it('nem NotFoundException neu deal khong ton tai/thuoc to chuc khac', async () => {
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(null) };
      const service = new DealsService({} as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await expect(service.update(organizationId, dealId, { title: 'X' })).rejects.toThrow(
        NotFoundException,
      );
    });

    // 11/12/2026: luu + ghi DEAL_UPDATED trong cung giao dich.
    it('chi cap nhat cac truong duoc cung cap, giu nguyen cac truong con lai, chuyen expectedCloseDate (string ISO) sang Date, phat DEAL_UPDATED', async () => {
      const existing = { id: dealId, organizationId, customerId: 'cus-1', ownerUserId: 'owner-1', title: 'Cu', value: 100, expectedCloseDate: null };
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(existing) };
      const managerMock = { save: jest.fn().mockImplementation((entity: any) => Promise.resolve(entity)) };
      const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };
      const outboxServiceMock = { record: jest.fn().mockResolvedValue(undefined) };
      const service = new DealsService(dataSourceMock as any, dealRepoMock as any, {} as any, outboxServiceMock as any, pipelinesMock() as any, trashMock() as any);

      const result = await service.update(organizationId, dealId, {
        title: 'Moi',
        expectedCloseDate: '2026-09-01',
      });

      expect(result.title).toBe('Moi');
      expect(result.value).toBe(100);
      expect(result.expectedCloseDate).toBeInstanceOf(Date);
      expect(outboxServiceMock.record).toHaveBeenCalledWith(managerMock, expect.objectContaining({
        eventType: EVENT_TYPES.DEAL_UPDATED,
        organizationId,
        payload: expect.objectContaining({ dealId, actorId: 'owner-1', title: 'Moi', value: 100, expectedCloseDate: '2026-09-01T00:00:00.000Z' }),
      }));
    });
  });

  describe('remove - pessimistic write lock + xoa idempotent (mirror TasksService.remove())', () => {
    it('nem NotFoundException neu deal khong ton tai/thuoc to chuc khac, KHONG mo transaction (tenant scoping)', async () => {
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(null) };
      const dataSourceMock = { transaction: jest.fn() };
      const service = new DealsService(dataSourceMock as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await expect(service.remove(organizationId, actorId, dealId)).rejects.toThrow(NotFoundException);
      expect(dataSourceMock.transaction).not.toHaveBeenCalled();
    });

    it('xoa thanh cong: khoa row bang pessimistic_write, remove() + ghi dung 1 event DEAL_DELETED trong cung transaction', async () => {
      const deal = { id: dealId, organizationId, customerId: 'cust-1' };
      const managerMock = {
        findOne: jest.fn().mockResolvedValue(deal),
        remove: jest.fn(async (entity: { id?: string }) => {
          // 11/12/2026: giong TypeORM - remove() dat khoa chinh cua entity thanh undefined.
          entity.id = undefined;
        }),
      };
      const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(deal) };
      const outboxServiceMock = { record: jest.fn().mockResolvedValue(undefined) };

      const service = new DealsService(dataSourceMock as any, dealRepoMock as any, {} as any, outboxServiceMock as any, pipelinesMock() as any, trashMock() as any);

      await expect(service.remove(organizationId, actorId, dealId)).resolves.toBeUndefined();

      expect(managerMock.findOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
      );
      expect(managerMock.remove).toHaveBeenCalledTimes(1);
      expect(outboxServiceMock.record).toHaveBeenCalledTimes(1);
      expect(outboxServiceMock.record).toHaveBeenCalledWith(
        managerMock,
        expect.objectContaining({
          eventType: EVENT_TYPES.DEAL_DELETED,
          payload: expect.objectContaining({ dealId, customerId: 'cust-1', actorId }),
        }),
      );
    });

    it('goi remove() tren deal da bi xoa truoc do khong nem loi (idempotent) - khong remove() lai, khong ghi outbox lai', async () => {
      const deal = { id: dealId, organizationId, customerId: 'cust-1' };
      const managerMock = {
        // Row da bi 1 request dong thoi khac xoa mat giua luc pre-check va luc khoa.
        findOne: jest.fn().mockResolvedValue(null),
        remove: jest.fn(),
      };
      const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };
      // Pre-check (khong khoa, dau ham) van thay deal ton tai tai thoi diem do.
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(deal) };
      const outboxServiceMock = { record: jest.fn().mockResolvedValue(undefined) };

      const service = new DealsService(dataSourceMock as any, dealRepoMock as any, {} as any, outboxServiceMock as any, pipelinesMock() as any, trashMock() as any);

      await expect(service.remove(organizationId, actorId, dealId)).resolves.toBeUndefined();

      expect(managerMock.remove).not.toHaveBeenCalled();
      expect(outboxServiceMock.record).not.toHaveBeenCalled();
    });
  });

  // 26/10/2026: pham vi 3 cap cho deal - truoc ngay nay Employee doc duoc MOI deal cua to chuc.
  describe('pham vi xem deal theo vai tro (caller)', () => {
    // 08/12/2026: pham vi lay tu vai tro (dataScope) - Employee: ca nhan, Manager: phong ban, Org Admin: toan doanh nghiep.
    const employee = { userId: actorId, permissions: [PERMISSIONS.DEAL_VIEW], departmentId: 'dept-1', dataScope: 'self' as const };
    const manager = { userId: actorId, permissions: [PERMISSIONS.DEAL_VIEW, PERMISSIONS.DEAL_DELETE, PERMISSIONS.CUSTOMER_CREATE], departmentId: 'dept-1', dataScope: 'department' as const };

    it('Org Admin (USER_MANAGE): chi loc theo to chuc', async () => {
      const dealRepoMock = { findAndCount: jest.fn().mockResolvedValue([[], 0]) };
      const service = new DealsService({} as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await service.findAll(organizationId, { page: 1, limit: 20 } as any, { ...employee, permissions: [PERMISSIONS.USER_MANAGE], dataScope: 'organization' as const });

      expect(dealRepoMock.findAndCount).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId } }));
    });

    it('Employee: deal minh phu trach HOAC deal cua khach hang minh phu trach (2 menh de OR)', async () => {
      const dealRepoMock = { findAndCount: jest.fn().mockResolvedValue([[], 0]) };
      const service = new DealsService({} as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await service.findAll(organizationId, { page: 1, limit: 20, stage: DealStage.NEW } as any, employee);

      expect(dealRepoMock.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: [
            { organizationId, ownerUserId: In([actorId]), stage: DealStage.NEW },
            { organizationId, customer: { ownerUserId: In([actorId]) }, stage: DealStage.NEW },
          ],
        }),
      );
    });

    it('Manager: tap nguoi dai dien gom ca thanh vien phong ban (read-model dim_user)', async () => {
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(null) };
      const dataSourceMock = { getRepository: jest.fn().mockReturnValue({ find: jest.fn().mockResolvedValue([{ userId: 'member-1' }]) }) };
      const service = new DealsService(dataSourceMock as any, dealRepoMock as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await expect(service.findById(organizationId, dealId, manager)).rejects.toThrow(NotFoundException);
      expect(dealRepoMock.findOne).toHaveBeenCalledWith({
        where: [
          { organizationId, ownerUserId: In([actorId, 'member-1']), id: dealId },
          { organizationId, customer: { ownerUserId: In([actorId, 'member-1']) }, id: dealId },
        ],
        relations: { pipelineStage: true },
      });
    });

    it('create: khach hang phai thuoc pham vi xem khach hang cua nguoi goi', async () => {
      const managerMock = { findOne: jest.fn().mockResolvedValue(null) };
      const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };
      const service = new DealsService(dataSourceMock as any, {} as any, {} as any, {} as any, pipelinesMock() as any, trashMock() as any);

      await expect(service.create(organizationId, actorId, { customerId: 'cust-1', title: 'X' }, employee)).rejects.toThrow(NotFoundException);
      expect(managerMock.findOne).toHaveBeenCalledWith(expect.anything(), {
        where: { id: 'cust-1', organizationId, ownerUserId: In([actorId]) },
      });
    });
  });

  // 10/12/2026: thung rac.
  describe('thung rac', () => {
    it('xoa deal: chup vao thung rac truoc khi xoa', async () => {
      const deal = { id: dealId, organizationId, title: 'Deal A', customerId: 'cust-1' };
      const managerMock = { findOne: jest.fn().mockResolvedValue(deal), remove: jest.fn(), insert: jest.fn() };
      const dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)) };
      const dealRepoMock = { findOne: jest.fn().mockResolvedValue(deal) };
      const trash = trashMock();
      const service = new DealsService(dataSourceMock as any, dealRepoMock as any, {} as any, { record: jest.fn() } as any, pipelinesMock() as any, trash as any);
      await service.remove(organizationId, actorId, dealId);
      expect(trash.record).toHaveBeenCalledWith(managerMock, expect.objectContaining({ entityType: 'deal', entityId: dealId, title: 'Deal A', snapshot: { deal }, deletedBy: actorId }));
      expect(trash.record.mock.invocationCallOrder[0]).toBeLessThan(managerMock.remove.mock.invocationCallOrder[0]);
    });

    it('khoi phuc deal: giai doan cu da xoa thi ve giai doan dau cua quy trinh, phat deal.restored', async () => {
      const trash = trashMock();
      const outbox = { record: jest.fn() };
      const service = new DealsService({} as any, {} as any, {} as any, outbox as any, pipelinesMock() as any, trash as any);
      service.onModuleInit();
      const handler = trash.register.mock.calls.find(([type]: [string]) => type === 'deal')[1];
      const manager = { insert: jest.fn() };
      await handler.restore(manager, { organizationId, snapshot: { deal: { id: dealId, title: 'Deal A', stageId: 'st-gone', pipelineId: 'p1', stage: DealStage.PROPOSAL } } }, actorId);
      expect(manager.insert).toHaveBeenCalledWith(expect.anything(), [expect.objectContaining({ id: dealId, stageId: 'st-new', stage: DealStage.NEW })]);
      expect(outbox.record).toHaveBeenCalledWith(manager, expect.objectContaining({ eventType: EVENT_TYPES.DEAL_RESTORED, payload: expect.objectContaining({ entityId: dealId }) }));
    });
  });
});
