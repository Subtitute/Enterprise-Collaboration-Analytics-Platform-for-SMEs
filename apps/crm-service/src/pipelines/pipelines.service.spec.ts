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

// 11/12/2026: phu them cac nhanh con lai - tao quy trinh mac dinh, danh sach kem so deal, doi mac dinh, giai doan.
describe('PipelinesService (luong day du)', () => {
  const org = 'org-1';
  const pipelines = [
    { id: 'p1', organizationId: org, isDefault: true, isActive: true, sortOrder: 0 },
    { id: 'p2', organizationId: org, isDefault: false, isActive: false, sortOrder: 1 },
  ];
  const stages = [
    { id: 's1', pipelineId: 'p1', kind: 'OPEN', name: 'Mới', sortOrder: 0, probability: 10 },
    { id: 's2', pipelineId: 'p1', kind: 'WON', name: 'Thắng', sortOrder: 900, probability: 100 },
    { id: 's3', pipelineId: 'p2', kind: 'OPEN', name: 'Gặp', sortOrder: 0, probability: 20 },
  ];

  function setup(manager: Record<string, jest.Mock> = {}) {
    const m: Record<string, jest.Mock> = {
      query: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      exists: jest.fn().mockResolvedValue(false),
      find: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((_e: unknown, data: any) => ({ ...data })),
      save: jest.fn(async (data: any) => (Array.isArray(data) ? data : { id: 'p1', ...data })),
      update: jest.fn(),
      delete: jest.fn(),
      ...manager,
    };
    const repos: Record<string, { find: jest.Mock }> = {
      SalesPipeline: { find: jest.fn().mockResolvedValue(pipelines) },
      PipelineStage: { find: jest.fn().mockResolvedValue(stages) },
    };
    const dataSource = {
      transaction: jest.fn((cb: any) => cb(m)),
      query: jest.fn().mockResolvedValue([{ stage_id: 's1', n: '4' }]),
      getRepository: jest.fn((entity: { name: string }) => repos[entity.name]),
    };
    const service = new PipelinesService(dataSource as any, { record: jest.fn() } as any);
    return { service, manager: m, dataSource };
  }

  it('to chuc moi: tao quy trinh mac dinh, gan deal cu, chi chay 1 lan', async () => {
    const { service, manager } = setup();
    await service.ensureDefault(org);
    await service.ensureDefault(org);
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ isDefault: true, isActive: true }));
    expect(manager.save).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ kind: 'WON', sortOrder: 900 }), expect.objectContaining({ kind: 'LOST', sortOrder: 901 })]));
    expect(manager.query).toHaveBeenCalledWith(expect.stringContaining('UPDATE deals'), [org, 'p1']);
    expect(manager.findOne).toHaveBeenCalledTimes(1);
  });

  it('da co quy trinh nhung khong co mac dinh: khong tao them', async () => {
    const { service, manager } = setup({ exists: jest.fn().mockResolvedValue(true) });
    await service.ensureDefault(org);
    expect(manager.save).not.toHaveBeenCalled();
    expect(manager.query).toHaveBeenCalledTimes(1);
  });

  it('khoi dong: loi cua mot to chuc chi ghi log', async () => {
    const { service, dataSource } = setup();
    dataSource.query.mockResolvedValueOnce([{ organization_id: 'org-x' }]);
    dataSource.transaction.mockRejectedValueOnce(new Error('db'));
    const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    await service.onApplicationBootstrap();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('org-x'));
  });

  it('list kem so deal tung giai doan', async () => {
    const { service } = setup({ findOne: jest.fn().mockResolvedValue(pipelines[0]) });
    const views = await service.list(org);
    expect(views[0].stages.map((s) => s.dealCount)).toEqual([4, 0]);
    expect(views[1].stages).toHaveLength(1);
  });

  it('create dat sau quy trinh cuoi va tra ve view', async () => {
    const { service, manager } = setup({ findOne: jest.fn().mockResolvedValue({ sortOrder: 4 }), save: jest.fn(async (d: any) => (Array.isArray(d) ? d : { ...d, id: 'p2' })) });
    const view = await service.create(org, { name: ' Dự án ', description: ' ', stages: [{ name: 'Gặp', probability: 20 }] } as any);
    expect(manager.create).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ name: 'Dự án', description: null, sortOrder: 5 }));
    expect(view.id).toBe('p2');
  });

  it('create tu choi ten giai doan trong hoac trung', async () => {
    const { service } = setup({ findOne: jest.fn().mockResolvedValue(pipelines[0]) });
    await expect(service.create(org, { name: 'X', stages: [{ name: ' ' }] } as any)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
    await expect(service.create(org, { name: 'X', stages: [{ name: 'A' }, { name: ' a ' }] } as any)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
  });

  it('update: doi mac dinh sang quy trinh khac va bat no', async () => {
    const p2 = { ...pipelines[1] };
    const { service, manager } = setup({ findOne: jest.fn().mockResolvedValue(p2) });
    await service.update(org, 'p2', { name: ' Mới ', description: ' Mô tả ', isDefault: true, isActive: true } as any);
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), { organizationId: org, isDefault: true }, { isDefault: false });
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mới', description: 'Mô tả', isDefault: true, isActive: true }));
  });

  it('update: tu choi dat mac dinh cho quy trinh tat va bo mac dinh', async () => {
    const { service } = setup({ findOne: jest.fn().mockResolvedValue({ ...pipelines[1] }) });
    await expect(service.update(org, 'p2', { isDefault: true } as any)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
    const other = setup({ findOne: jest.fn().mockResolvedValue({ ...pipelines[0] }) });
    await expect(other.service.update(org, 'p1', { isDefault: false } as any)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
  });

  it('update / remove bao khong tim thay', async () => {
    const { service } = setup();
    await expect(service.update(org, 'x', {} as any)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_NOT_FOUND } });
    await expect(service.remove(org, 'x')).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_NOT_FOUND } });
  });

  it('remove quy trinh khong con deal; tu choi quy trinh mac dinh', async () => {
    const { service, manager } = setup({ findOne: jest.fn().mockResolvedValue({ ...pipelines[1] }) });
    await service.remove(org, 'p2');
    expect(manager.delete).toHaveBeenCalledTimes(2);
    const def = setup({ findOne: jest.fn().mockResolvedValue({ ...pipelines[0] }) });
    await expect(def.service.remove(org, 'p1')).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
  });

  it('addStage them sau giai doan dang theo cuoi; toi da 15', async () => {
    const { service, manager } = setup({ findOne: jest.fn().mockResolvedValue(pipelines[0]), find: jest.fn().mockResolvedValue(stages.slice(0, 2)) });
    await service.addStage(org, 'p1', { name: ' Báo giá ', probability: 40 });
    expect(manager.create).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ name: 'Báo giá', sortOrder: 1, kind: 'OPEN' }));
    const full = Array.from({ length: 15 }, (_, i) => ({ id: `o${i}`, kind: 'OPEN', name: `G${i}`, sortOrder: i }));
    const many = setup({ findOne: jest.fn().mockResolvedValue(pipelines[0]), find: jest.fn().mockResolvedValue(full) });
    await expect(many.service.addStage(org, 'p1', { name: 'X', probability: 1 })).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
  });

  it('updateStage doi ten, xac suat; khoa xac suat Thang/Thua', async () => {
    const { service, manager } = setup({ findOne: jest.fn().mockResolvedValue({ ...stages[0] }), find: jest.fn().mockResolvedValue(stages.slice(0, 2)), save: jest.fn(async (d: any) => d) });
    await service.updateStage(org, 's1', { name: ' Liên hệ ', probability: 15 } as any);
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Liên hệ', probability: 15 }));
    const won = setup({ findOne: jest.fn().mockResolvedValue({ ...stages[1] }) });
    await expect(won.service.updateStage(org, 's2', { probability: 90 } as any)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
    const missing = setup();
    await expect(missing.service.updateStage(org, 'x', {} as any)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_STAGE_NOT_FOUND } });
  });

  it('reorder hop le cap nhat thu tu', async () => {
    const { service, manager } = setup({ findOne: jest.fn().mockResolvedValue(pipelines[0]), find: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]) });
    await service.reorder(org, 'p1', ['b', 'a']);
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), { id: 'b', organizationId: org }, { sortOrder: 0 });
  });

  it('removeStage: giai doan dich khong hop le', async () => {
    const all: Record<string, any> = { s1: stages[0], s3: stages[2] };
    const { service } = setup({
      findOne: jest.fn(async (_e: unknown, { where }: any) => all[where.id] ?? null),
      count: jest.fn().mockResolvedValue(2),
      find: jest.fn().mockResolvedValue([{ id: 'd1' }]),
    });
    await expect(service.removeStage(org, 's1', 'actor', 's3')).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
  });

  it('firstOpenStage, isPipelineActive, stagesById, findStage', async () => {
    const m = setup({ findOne: jest.fn().mockResolvedValueOnce(pipelines[0]).mockResolvedValueOnce(stages[0]) });
    await expect(m.service.firstOpenStage(m.manager as any, org)).resolves.toEqual(stages[0]);
    const none = setup();
    await expect(none.service.firstOpenStage(none.manager as any, org)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_NOT_FOUND } });
    const off = setup({ findOne: jest.fn().mockResolvedValue(pipelines[1]) });
    await expect(off.service.firstOpenStage(off.manager as any, org, 'p2')).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INACTIVE } });
    const empty = setup({ findOne: jest.fn().mockResolvedValueOnce(pipelines[0]).mockResolvedValueOnce(null) });
    await expect(empty.service.firstOpenStage(empty.manager as any, org)).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.PIPELINE_INVALID } });
    await expect(off.service.isPipelineActive(off.manager as any, org, 'p2')).resolves.toBe(false);
    await expect(none.service.isPipelineActive(none.manager as any, org, 'x')).resolves.toBe(false);
    await expect(none.service.stagesById(org, [])).resolves.toEqual(new Map());
    expect((await none.service.stagesById(org, ['s1'])).get('s3')).toEqual(stages[2]);
    await expect(none.service.findStage(none.manager as any, org, 's1')).resolves.toBeNull();
  });
});
