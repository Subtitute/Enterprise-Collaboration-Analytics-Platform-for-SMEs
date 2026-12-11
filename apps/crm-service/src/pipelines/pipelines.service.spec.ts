import { ERROR_CODES } from '@app/common-dto';
import { PipelinesService } from './pipelines.service';

// 10/12/2026: rang buoc cua quy trinh ban hang (DB duoc mock).
describe('PipelinesService', () => {
  const org = 'org-1';

  function createService(manager: Record<string, jest.Mock>) {
    const dataSource = {
      transaction: jest.fn((cb: any) => cb(manager)),
      query: jest.fn().mockResolvedValue([]),
      getRepository: jest.fn(() => ({ find: jest.fn().mockResolvedValue([]) })),
    };
    const outbox = { record: jest.fn() };
    return { service: new PipelinesService(dataSource as any, outbox as any), outbox };
  }

  it('khong tat duoc quy trinh mac dinh', async () => {
    const manager = { findOne: jest.fn().mockResolvedValue({ id: 'p1', organizationId: org, isDefault: true, isActive: true }), save: jest.fn(), update: jest.fn() };
    const { service } = createService(manager);
    await expect(service.update(org, 'p1', { isActive: false })).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('khong xoa quy trinh con deal', async () => {
    const manager = { findOne: jest.fn().mockResolvedValue({ id: 'p2', organizationId: org, isDefault: false }), count: jest.fn().mockResolvedValue(3), delete: jest.fn() };
    const { service } = createService(manager);
    await expect(service.remove(org, 'p2')).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_HAS_DEALS, errorParams: { count: 3 } } });
    expect(manager.delete).not.toHaveBeenCalled();
  });

  it('xoa giai doan con deal ma khong chon giai doan dich: tu choi kem so deal', async () => {
    const stage = { id: 's1', organizationId: org, pipelineId: 'p1', kind: 'OPEN' };
    const manager = { findOne: jest.fn().mockResolvedValue(stage), count: jest.fn().mockResolvedValue(2), find: jest.fn().mockResolvedValue([{ id: 'd1' }]), delete: jest.fn() };
    const { service } = createService(manager);
    await expect(service.removeStage(org, 's1', 'actor')).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_STAGE_HAS_DEALS, errorParams: { count: 1 } } });
    expect(manager.delete).not.toHaveBeenCalled();
  });

  it('khong xoa giai doan dang theo cuoi cung va giai doan Thang/Thua', async () => {
    const only = { findOne: jest.fn().mockResolvedValue({ id: 's1', organizationId: org, pipelineId: 'p1', kind: 'OPEN' }), count: jest.fn().mockResolvedValue(1) };
    await expect(createService(only).service.removeStage(org, 's1', 'actor')).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
    const won = { findOne: jest.fn().mockResolvedValue({ id: 's9', organizationId: org, pipelineId: 'p1', kind: 'WON' }) };
    await expect(createService(won).service.removeStage(org, 's9', 'actor')).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
  });

  it('chuyen deal khi xoa giai doan: phat su kien cho tung deal roi xoa', async () => {
    const stages: Record<string, any> = {
      s1: { id: 's1', organizationId: org, pipelineId: 'p1', kind: 'OPEN', name: 'A', probability: 10, legacyStage: null },
      s2: { id: 's2', organizationId: org, pipelineId: 'p1', kind: 'OPEN', name: 'B', probability: 40, legacyStage: null },
    };
    const manager = {
      findOne: jest.fn(async (_e: unknown, { where }: any) => stages[where.id] ?? { id: where.id, organizationId: org }),
      count: jest.fn().mockResolvedValue(2),
      find: jest.fn().mockResolvedValue([{ id: 'd1', customerId: 'c', title: 't', value: 5, stageId: 's1' }]),
      save: jest.fn(async (entity: unknown) => entity),
      delete: jest.fn(),
    };
    const { service, outbox } = createService(manager);
    await service.removeStage(org, 's1', 'actor', 's2').catch(() => undefined);
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1', stageId: 's2' }));
    expect(outbox.record).toHaveBeenCalledWith(manager, expect.objectContaining({ payload: expect.objectContaining({ dealId: 'd1', fromStageId: 's1', toStageId: 's2', probability: 40 }) }));
    expect(manager.delete).toHaveBeenCalled();
  });

  it('sap xep phai gom dung cac giai doan dang theo', async () => {
    const manager = { findOne: jest.fn().mockResolvedValue({ id: 'p1', organizationId: org }), find: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]), update: jest.fn() };
    const { service } = createService(manager);
    await expect(service.reorder(org, 'p1', ['a'])).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
    expect(manager.update).not.toHaveBeenCalled();
  });
});
