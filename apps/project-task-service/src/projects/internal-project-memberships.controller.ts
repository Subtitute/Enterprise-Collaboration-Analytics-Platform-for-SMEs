import { Controller, Get, Headers, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { INTERNAL_SHARED_SECRET_HEADER } from '@app/common-dto';
import { Public, expectedInternalSecret, isValidInternalSecret } from '@app/common-guard';
import { ProjectMembershipSnapshot, ProjectMembershipSnapshotService } from './project-membership-snapshot.service';

// 10/12/2026: isValidInternalSecret chuyen ve @app/common-guard (dung chung voi endpoint noi bo cua iam-service).
export { isValidInternalSecret };

/**
 * 26/10/2026: endpoint NOI BO service-to-service (Document Service backfill read-model thanh vien
 * du an) - `GET /api/v1/internal/project-memberships`. Khong thuoc nguoi dung/to chuc nao nen danh
 * dau @Public() (InternalAuthGuard doi header x-user-id/x-org-id cua Gateway) va TU kiem tra
 * `x-internal-secret`. Gateway KHONG dinh tuyen tien to /api/v1/internal (proxy-routes.config.ts)
 * va cong 3002 khong mo ra host, nen chi container trong internal-net goi duoc; bi mat la lop thu 2.
 */
@ApiExcludeController()
@Public()
@Controller('internal/project-memberships')
export class InternalProjectMembershipsController {
  constructor(private readonly snapshotService: ProjectMembershipSnapshotService) {}

  @Get()
  snapshot(@Headers(INTERNAL_SHARED_SECRET_HEADER) secret?: string): Promise<ProjectMembershipSnapshot> {
    if (!isValidInternalSecret(secret, expectedInternalSecret())) {
      throw new UnauthorizedException('Thieu hoac sai internal shared-secret');
    }
    return this.snapshotService.snapshot();
  }
}
