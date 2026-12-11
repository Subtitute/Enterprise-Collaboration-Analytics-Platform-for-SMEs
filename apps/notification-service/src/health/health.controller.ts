import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { Public } from '@app/common-guard';

/**
 * 22/08/2026: fix audit "moi /health chi la liveness-only" - dung @nestjs/terminus kiem tra that ket noi CSDL.
 * Route va @Public() giu nguyen (Gateway public-route allowlist + Docker healthcheck phu thuoc GET /health).
 * 10/12/2026: MongoDB -> PostgreSQL nen doi MongooseHealthIndicator sang TypeOrmHealthIndicator.
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
  ) {}

  @Public()
  @Get()
  @HealthCheck()
  check() {
    return this.health.check([() => this.db.pingCheck('database')]);
  }
}
