import { HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { IS_PUBLIC_KEY } from '@app/common-guard';
import { HealthController } from './health.controller';

/**
 * 22/08/2026: unit test /health dung @nestjs/terminus.
 * 10/12/2026: MongoDB -> PostgreSQL - indicator doi sang TypeOrmHealthIndicator.pingCheck('database').
 */
describe('HealthController', () => {
  it('@Public() va ping that CSDL qua TypeORM', async () => {
    const health = { check: jest.fn(async (indicators: Array<() => unknown>) => Promise.all(indicators.map((i) => i()))) };
    const db = { pingCheck: jest.fn().mockResolvedValue({ database: { status: 'up' } }) };
    const controller = new HealthController(health as unknown as HealthCheckService, db as unknown as TypeOrmHealthIndicator);

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, HealthController.prototype.check)).toBe(true);
    await expect(controller.check()).resolves.toEqual([{ database: { status: 'up' } }]);
    expect(db.pingCheck).toHaveBeenCalledWith('database');
  });

  it('CSDL loi -> loi lan truyen len de Terminus tra 503', async () => {
    const health = { check: jest.fn(async (indicators: Array<() => unknown>) => Promise.all(indicators.map((i) => i()))) };
    const db = { pingCheck: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) };
    const controller = new HealthController(health as unknown as HealthCheckService, db as unknown as TypeOrmHealthIndicator);

    await expect(controller.check()).rejects.toThrow('ECONNREFUSED');
  });
});
