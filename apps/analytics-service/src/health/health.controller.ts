import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { Public } from '@app/common-guard';

/**
 * 22/08/2026: fix audit "moi /health cua backend chi la liveness-only - {status:'ok'} co dinh
 * bat ke dependency that co song hay khong". Doi sang @nestjs/terminus:
 * TypeOrmHealthIndicator.pingCheck('database') chay SELECT 1 qua chinh DataSource TypeORM.
 *
 * QUAN TRONG: giu nguyen route GET /health (khong doi ten/prefix) va @Public() - Docker healthcheck
 * (infra/docker-compose.yml, block analytics-service) va danh sach PUBLIC_GATEWAY_ROUTES cua Gateway
 * deu phu thuoc dung duong dan /api/v1/health nay khong qua xac thuc JWT.
 *
 * 10/12/2026: bo indicator Redis - cache nam trong bo nho (cache/cache.service.ts).
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly healthCheckService: HealthCheckService,
    private readonly typeOrmIndicator: TypeOrmHealthIndicator,
  ) {}

  @Public()
  @Get()
  @HealthCheck()
  check() {
    return this.healthCheckService.check([() => this.typeOrmIndicator.pingCheck('database')]);
  }
}
