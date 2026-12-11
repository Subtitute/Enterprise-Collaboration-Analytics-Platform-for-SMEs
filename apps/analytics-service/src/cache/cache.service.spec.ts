import { CacheService } from './cache.service';

// 10/12/2026: cache trong bo nho thay Redis.
describe('CacheService', () => {
  afterEach(() => jest.useRealTimers());

  it('doc lai dung gia tri trong TTL, het TTL thi coi nhu cache miss', async () => {
    jest.useFakeTimers();
    const cache = new CacheService();
    await cache.setJson('k', { a: 1 }, 8);
    await expect(cache.getJson('k')).resolves.toEqual({ a: 1 });
    jest.advanceTimersByTime(8000);
    await expect(cache.getJson('k')).resolves.toBeNull();
  });

  it('moi lan doc la ban sao doc lap; TTL <= 0 thi khong ghi', async () => {
    const cache = new CacheService();
    await cache.setJson('k', { list: [1] }, 60);
    const first = await cache.getJson<{ list: number[] }>('k');
    first!.list.push(2);
    await expect(cache.getJson('k')).resolves.toEqual({ list: [1] });
    await cache.setJson('zero', 1, 0);
    await expect(cache.getJson('zero')).resolves.toBeNull();
  });

  it('vuot 1000 muc thi bo muc ghi som nhat', async () => {
    const cache = new CacheService();
    for (let i = 0; i <= 1000; i += 1) await cache.setJson(`k${i}`, i, 60);
    await expect(cache.getJson('k0')).resolves.toBeNull();
    await expect(cache.getJson('k1000')).resolves.toBe(1000);
  });
});
