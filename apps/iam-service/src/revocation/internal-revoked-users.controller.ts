import { Controller, Get, Headers, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { INTERNAL_SHARED_SECRET_HEADER } from '@app/common-dto';
import { Public, RevokedUsersResponse, expectedInternalSecret, isValidInternalSecret } from '@app/common-guard';
import { RevocationService } from './revocation.service';

/**
 * 10/12/2026: `GET /api/v1/internal/revoked-users` - Gateway va cac server WebSocket (notification,
 * analytics, messaging) lam moi danh sach tai khoan bi thu hoi moi 5 giay (RevokedUsersService trong
 * @app/common-guard). Cung mau voi /internal/project-memberships cua project-task-service: @Public() vi
 * khong co nguoi dung, tu kiem tra `x-internal-secret`; Gateway khong dinh tuyen tien to /api/v1/internal.
 */
@ApiExcludeController()
@Public()
@Controller('internal/revoked-users')
export class InternalRevokedUsersController {
  constructor(private readonly revocationService: RevocationService) {}

  @Get()
  async list(@Headers(INTERNAL_SHARED_SECRET_HEADER) secret?: string): Promise<RevokedUsersResponse> {
    if (!isValidInternalSecret(secret, expectedInternalSecret())) {
      throw new UnauthorizedException('Thieu hoac sai internal shared-secret');
    }
    return { userIds: await this.revocationService.listRevokedUserIds() };
  }
}
