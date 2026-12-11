import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PERMISSIONS } from '@app/common-dto';
import { TrashItem } from './trash-item.entity';
import { TrashModule } from './trash.module';
import { TrashService, restoreRows, snapshotRows } from './trash.service';
import { createTrashController } from './trash.controller';

// 11/12/2026: kiem thu thung rac dung chung - pham vi theo quyen, khoi phuc, xoa han, tu xoa muc qua han.

const ORG = 'org-1';
const manager_ = { userId: 'u-admin', permissions: [PERMISSIONS.TRASH_MANAGE] };
const owner = { userId: 'u-1', permissions: [] };
const stranger = { userId: 'u-2', permissions: [] };
const item = (overrides: Record<string, unknown> = {}) =>
  ({ id: 't-1', organizationId: ORG, entityType: 'deal', entityId: 'd-1', deletedBy: 'u-1', status: 'IN_TRASH', snapshot: { deal: { id: 'd-1' } }, ...overrides }) as unknown as TrashItem;

function setup(options: { retentionDays?: number } = {}) {
  const manager = {
    create: jest.fn((_e: unknown, data: Record<string, unknown>) => data),
    save: jest.fn(async (data: unknown) => data),
    findOne: jest.fn(async () => item() as TrashItem | null),
    update: jest.fn(),
    find: jest.fn(async () => [{ id: 'r-1' }]),
    insert: jest.fn(),
  };
  const qb = { where: jest.fn(), andWhere: jest.fn(), take: jest.fn(), getMany: jest.fn(async () => [item({ id: 't-9', entityType: 'file' })]) };
  qb.where.mockReturnValue(qb);
  qb.andWhere.mockReturnValue(qb);
  qb.take.mockReturnValue(qb);
  const repo = { find: jest.fn(async () => [item()]), update: jest.fn(), createQueryBuilder: jest.fn(() => qb) };
  const dataSource = { transaction: jest.fn((cb: (m: typeof manager) => unknown) => cb(manager)), getRepository: jest.fn(() => repo) };
  const service = new TrashService(dataSource as never, { path: 'trash/test', ...options });
  return { service, manager, repo, dataSource };
}

afterEach(() => {
  delete process.env.TRASH_RETENTION_DAYS;
  jest.useRealTimers();
});

describe('TrashService', () => {
  it('so ngay giu: cau hinh module > bien moi truong > 30', () => {
    expect(setup({ retentionDays: 7 }).service.retentionDays).toBe(7);
    process.env.TRASH_RETENTION_DAYS = '14';
    expect(setup().service.retentionDays).toBe(14);
    process.env.TRASH_RETENTION_DAYS = 'abc';
    expect(setup().service.retentionDays).toBe(30);
  });

  it('record cat tieu de, sao chep snapshot va dat han xoa', async () => {
    const { service, manager } = setup({ retentionDays: 1 });
    const snapshot = { at: new Date('2026-12-11T00:00:00Z') };
    await service.record(manager as never, { organizationId: ORG, entityType: 'deal', entityId: 'd-1', title: 'x'.repeat(400), snapshot, deletedBy: 'u-1' });
    const data = manager.create.mock.calls[0][1] as { title: string; snapshot: Record<string, unknown>; purgeAfter: Date; status: string };
    expect(data.title).toHaveLength(300);
    expect(data.snapshot).toEqual({ at: '2026-12-11T00:00:00.000Z' });
    expect(data.status).toBe('IN_TRASH');
    expect(data.purgeAfter.getTime() - Date.now()).toBeGreaterThan(23 * 3_600_000);
  });

  it('list: nguoi quan ly thay het, nguoi khac chi muc minh xoa; khong tra snapshot', async () => {
    const { service, repo } = setup();
    const rows = await service.list(ORG, manager_, { status: 'RESTORED', type: 'deal' });
    expect(repo.find).toHaveBeenLastCalledWith(expect.objectContaining({ where: { organizationId: ORG, entityType: 'deal', status: 'RESTORED' } }));
    expect(rows[0]).not.toHaveProperty('snapshot');
    await service.list(ORG, owner, { status: 'bogus' });
    expect(repo.find).toHaveBeenLastCalledWith(expect.objectContaining({ where: { organizationId: ORG, deletedBy: 'u-1' } }));
  });

  describe('restore', () => {
    it('goi handler da dang ky roi danh dau RESTORED', async () => {
      const { service, manager } = setup();
      const restore = jest.fn(async () => undefined);
      service.register('deal', { restore });
      await service.restore(ORG, 't-1', owner);
      expect(restore).toHaveBeenCalledWith(manager, expect.objectContaining({ id: 't-1' }), 'u-1');
      expect(manager.update).toHaveBeenCalledWith(TrashItem, { id: 't-1' }, expect.objectContaining({ status: 'RESTORED', restoredBy: 'u-1', snapshot: null }));
    });

    it('loai chua dang ky hoac khong con snapshot', async () => {
      const { service, manager } = setup();
      await expect(service.restore(ORG, 't-1', owner)).rejects.toBeInstanceOf(BadRequestException);
      service.register('deal', { restore: jest.fn() });
      manager.findOne.mockResolvedValueOnce(item({ snapshot: null }));
      await expect(service.restore(ORG, 't-1', owner)).rejects.toBeInstanceOf(BadRequestException);
    });

    it.each([
      ['23505', 'duplicate'],
      ['23503', 'parent'],
    ])('loi CSDL %s doi thanh xung dot (%s)', async (code, detail) => {
      const { service } = setup();
      service.register('deal', { restore: jest.fn(async () => Promise.reject(Object.assign(new Error('pg'), { code }))) });
      await expect(service.restore(ORG, 't-1', owner)).rejects.toMatchObject({ response: expect.objectContaining({ errorParams: { detail } }) });
      await expect(service.restore(ORG, 't-1', owner)).rejects.toBeInstanceOf(ConflictException);
    });

    it('loi khac nem nguyen', async () => {
      const { service } = setup();
      service.register('deal', { restore: jest.fn(async () => Promise.reject(new Error('boom'))) });
      await expect(service.restore(ORG, 't-1', owner)).rejects.toThrow('boom');
    });

    it('nguoi khac khong thay muc cua minh; muc khong ton tai', async () => {
      const { service, manager } = setup();
      await expect(service.restore(ORG, 't-1', stranger)).rejects.toBeInstanceOf(NotFoundException);
      manager.findOne.mockResolvedValueOnce(null);
      await expect(service.restore(ORG, 't-1', manager_)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('purge', () => {
    it('chi nguoi quan ly duoc xoa han; goi don tai nguyen ngoai', async () => {
      const { service, repo } = setup();
      const purge = jest.fn(async () => undefined);
      service.register('deal', { restore: jest.fn(), purge });
      await expect(service.purge(ORG, 't-1', owner)).rejects.toBeInstanceOf(ForbiddenException);
      await service.purge(ORG, 't-1', manager_);
      expect(purge).toHaveBeenCalledWith(expect.objectContaining({ id: 't-1' }));
      expect(repo.update).toHaveBeenCalledWith({ id: 't-1', status: 'IN_TRASH' }, expect.objectContaining({ status: 'PURGED', snapshot: null }));
    });

    it('purgeExpired xoa han muc qua han, ke ca loai khong co handler', async () => {
      const { service, repo } = setup();
      await expect(service.purgeExpired()).resolves.toBe(1);
      expect(repo.update).toHaveBeenCalledWith({ id: 't-9', status: 'IN_TRASH' }, expect.objectContaining({ status: 'PURGED' }));
    });

    it('hen gio moi gio, loi chi ghi log, dung khi module huy', async () => {
      jest.useFakeTimers();
      const { service, repo } = setup();
      const warn = jest.spyOn((service as unknown as { logger: { warn: () => void } }).logger, 'warn').mockImplementation(() => undefined);
      repo.createQueryBuilder.mockImplementationOnce(() => {
        throw new Error('db down');
      });
      service.onModuleInit();
      jest.advanceTimersByTime(3_600_000);
      for (let i = 0; i < 5; i++) await Promise.resolve();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('db down'));
      service.onModuleDestroy();
      expect(jest.getTimerCount()).toBe(0);
      new TrashService({} as never, { path: 'x' }).onModuleDestroy();
    });
  });

  it('snapshotRows / restoreRows', async () => {
    const { manager } = setup();
    await expect(snapshotRows(manager as never, TrashItem, { id: 'r-1' })).resolves.toEqual([{ id: 'r-1' }]);
    await restoreRows(manager as never, TrashItem, []);
    await restoreRows(manager as never, TrashItem, 'not rows');
    expect(manager.insert).not.toHaveBeenCalled();
    await restoreRows(manager as never, TrashItem, [{ id: 'r-1' }]);
    expect(manager.insert).toHaveBeenCalledWith(TrashItem, [{ id: 'r-1' }]);
  });
});

describe('TrashModule / controller', () => {
  it('forRoot tao controller theo duong dan va factory TrashService', () => {
    const mod = TrashModule.forRoot({ path: 'trash/crm' });
    expect(mod.controllers).toHaveLength(1);
    const factory = mod.providers?.[1] as { useFactory: (ds: unknown, o: unknown) => unknown };
    expect(factory.useFactory({}, { path: 'trash/crm' })).toBeInstanceOf(TrashService);
  });

  it('controller chuyen tiep theo to chuc cua nguoi goi', async () => {
    const trash = { list: jest.fn(async () => []), restore: jest.fn(async () => undefined), purge: jest.fn(async () => undefined) };
    const Controller = createTrashController('trash/test') as new (s: unknown) => {
      list(c: unknown, s?: string, t?: string): Promise<unknown>;
      restore(c: unknown, id: string): Promise<unknown>;
      purge(c: unknown, id: string): Promise<unknown>;
    };
    const controller = new Controller(trash);
    const caller = { organizationId: ORG, userId: 'u-1', permissions: [] };
    await controller.list(caller, 'IN_TRASH', 'deal');
    expect(trash.list).toHaveBeenCalledWith(ORG, caller, { status: 'IN_TRASH', type: 'deal' });
    await expect(controller.restore(caller, 't-1')).resolves.toEqual({ restored: true });
    await expect(controller.purge(caller, 't-1')).resolves.toEqual({ purged: true });
  });
});
