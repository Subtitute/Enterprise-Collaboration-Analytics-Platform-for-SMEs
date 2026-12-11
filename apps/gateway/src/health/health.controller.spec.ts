import type { HealthCheckService } from '@nestjs/terminus';
import { IS_PUBLIC_KEY } from '@app/common-guard';
import { HealthController } from './health.controller';

/**
 * 22/08/2026: unit test /health cua Gateway.
 * 10/12/2026: bo Redis - Gateway khong con ket noi ha tang rieng nao, /health la liveness (danh sach
 * indicator rong). Dung mock thu cong, cung quy uoc voi jwt-auth.middleware.spec.ts.
 */
describe('HealthController', () => {
  it('van la @Public() - khong yeu cau JWT (Docker healthcheck goi khong kem token)', () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, HealthController.prototype.check)).toBe(true);
  });

  it('uy quyen cho HealthCheckService.check() voi danh sach indicator rong', async () => {
    const health = { check: jest.fn().mockResolvedValue({ status: 'ok', info: {}, error: {}, details: {} }) };
    const controller = new HealthController(health as unknown as HealthCheckService);

    await expect(controller.check()).resolves.toMatchObject({ status: 'ok' });
    expect(health.check).toHaveBeenCalledWith([]);
  });
});
