import { HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { IS_PUBLIC_KEY } from '@app/common-guard';
import { HealthController } from './health.controller';

/**
 * 22/08/2026: unit test HealthController (@nestjs/terminus) - mock thu cong tung dependency, khoi tao
 * controller bang `new`, khong dung TestingModule.
 * 10/12/2026: bo indicator Redis (cache trong bo nho) - chi con ping database.
 */
describe('HealthController', () => {
  it('van la @Public() va chi kiem tra database', async () => {
    const health = { check: jest.fn(async (indicators: Array<() => unknown>) => Promise.all(indicators.map((i) => i()))) };
    const db = { pingCheck: jest.fn().mockResolvedValue({ database: { status: 'up' } }) };
    const controller = new HealthController(
      health as unknown as HealthCheckService,
      db as unknown as TypeOrmHealthIndicator,
    );

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, HealthController.prototype.check)).toBe(true);
    await expect(controller.check()).resolves.toEqual([{ database: { status: 'up' } }]);
    expect(db.pingCheck).toHaveBeenCalledWith('database');
  });
});
