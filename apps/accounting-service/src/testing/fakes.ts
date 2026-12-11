import { ChartIndex } from '../ledger/ledger-rules';
import { TT133_ACCOUNTS } from '../ledger/chart-catalog';
import { DEFAULT_ACCOUNT_MAPPING } from '../entities/accounting-settings.entity';

// 11/12/2026: gia lap DataSource/EntityManager cho kiem thu service ke toan, khong can DB that. Thu muc testing/
// khong tinh vao do phu (coveragePathIgnorePatterns trong package.json).

export const ORG = 'org-1';
export const USER = 'user-1';

/* eslint-disable @typescript-eslint/no-explicit-any */
const fn = (impl?: (...args: any[]) => any): jest.Mock => (impl ? jest.fn(impl) : jest.fn()) as jest.Mock;

/** Danh muc TT133 day du, moi tai khoan dang dung. */
export function tt133Chart(): ChartIndex {
  return new ChartIndex(TT133_ACCOUNTS.map((a) => ({ code: a.code, name: a.name, balanceSide: a.balanceSide, tracksPartner: !!a.tracksPartner, isActive: true })));
}

export const defaultSettings = (overrides: Record<string, unknown> = {}) => ({
  organizationId: ORG,
  invoiceSeries: 'HD',
  defaultVatRate: 10,
  openingDate: null,
  accountMapping: { ...DEFAULT_ACCOUNT_MAPPING },
  ...overrides,
});

/** Cau SQL tho: tra ve dong theo chuoi con dau tien khop. */
export type QueryRoutes = Array<[string, unknown[] | ((params: unknown[]) => unknown[])]>;

export function fakeManager(routes: QueryRoutes = []) {
  return {
    routes,
    query: fn(async (sql: string, params: unknown[] = []) => {
      const route = routes.find(([match]) => sql.includes(match));
      if (!route) return [];
      return typeof route[1] === 'function' ? route[1](params) : route[1];
    }),
    findOne: fn(async () => null),
    find: fn(async () => []),
    count: fn(async () => 0),
    exists: fn(async () => false),
    create: fn((_entity: unknown, data: Record<string, unknown>) => ({ ...data })),
    // save(entity) hoac save(Entity, data): tra ve ban ghi kem id.
    save: fn(async (first: unknown, second?: unknown) => ({ id: 'saved-id', ...((second ?? first) as object) })),
    insert: fn(async () => ({})),
    update: fn(async () => ({})),
    delete: fn(async () => ({})),
  };
}
export type FakeManager = ReturnType<typeof fakeManager>;

export function fakeQueryBuilder(result: { many?: unknown[]; total?: number; raw?: unknown[] } = {}) {
  const qb: Record<string, jest.Mock> = {};
  for (const name of ['where', 'andWhere', 'orderBy', 'addOrderBy', 'skip', 'take', 'insert', 'into', 'values', 'orIgnore', 'returning']) {
    qb[name] = fn(() => qb);
  }
  qb.getManyAndCount = fn(async () => [result.many ?? [], result.total ?? (result.many ?? []).length]);
  qb.getMany = fn(async () => result.many ?? []);
  qb.execute = fn(async () => ({ raw: result.raw ?? [] }));
  return qb;
}

export function fakeRepo(overrides: Record<string, jest.Mock> = {}) {
  return {
    find: fn(async () => []),
    findOne: fn(async () => null),
    exists: fn(async () => false),
    create: fn((data: Record<string, unknown>) => ({ ...data })),
    save: fn(async (data: Record<string, unknown>) => ({ id: 'saved-id', ...data })),
    update: fn(async () => ({})),
    delete: fn(async () => ({})),
    createQueryBuilder: fn(() => fakeQueryBuilder()),
    ...overrides,
  };
}
export type FakeRepo = ReturnType<typeof fakeRepo>;

/** DataSource gia: transaction() chay callback voi cung manager; getRepository() theo ten entity. */
export function fakeDataSource(manager: FakeManager, repos: Record<string, FakeRepo> = {}) {
  return {
    manager,
    transaction: fn(async (cb: (m: FakeManager) => unknown) => cb(manager)),
    query: manager.query,
    getRepository: fn((entity: { name: string }) => {
      repos[entity.name] ??= fakeRepo();
      return repos[entity.name];
    }),
    createQueryBuilder: fn(() => fakeQueryBuilder()),
    repos,
  };
}
export type FakeDataSource = ReturnType<typeof fakeDataSource>;

/** Doi tuong gia voi moi thuoc tinh la jest.fn (cho service phu thuoc va kiem thu controller). */
export function autoMock(): Record<string, jest.Mock> {
  const cache: Record<string, jest.Mock> = {};
  return new Proxy(cache, {
    get: (target, prop: string) => {
      if (prop === 'then') return undefined;
      target[prop] ??= fn(async (...args: unknown[]) => ({ method: prop, args }));
      return target[prop];
    },
  });
}
