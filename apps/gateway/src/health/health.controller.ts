import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { Public } from '@app/common-guard';

/**
 * 22/08/2026: /health cua Gateway dung @nestjs/terminus.
 *
 * 10/12/2026: bo kiem tra Redis (he thong khong con Redis). Gateway khong co ket noi ha tang rieng nao khac:
 * rate-limit nam trong bo nho, danh sach thu hoi la ban sao lay tu iam-service. Docker chi khoi dong Gateway
 * sau khi moi service phia sau healthy (depends_on), nen /health o day la liveness.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthCheckService) {}

  @Public()
  @Get()
  @HealthCheck()
  check() {
    return this.health.check([]);
  }
}
