import { Global, Module } from '@nestjs/common';
import { expectedInternalSecret } from './internal-secret';
import { REVOKED_USERS_OPTIONS, RevokedUsersOptions, RevokedUsersService } from './revoked-users.service';

/**
 * 10/12/2026: thay RedisModule o Gateway va 3 server WebSocket (notification, analytics, messaging).
 * Doc IAM_SERVICE_URL (mac dinh http://localhost:3001 khi chay ngoai Docker) va INTERNAL_SHARED_SECRET.
 */
@Global()
@Module({
  providers: [
    {
      provide: REVOKED_USERS_OPTIONS,
      useFactory: (): RevokedUsersOptions => ({
        iamUrl: process.env.IAM_SERVICE_URL ?? 'http://localhost:3001',
        internalSecret: expectedInternalSecret(),
      }),
    },
    RevokedUsersService,
  ],
  exports: [RevokedUsersService],
})
export class RevokedUsersModule {}
