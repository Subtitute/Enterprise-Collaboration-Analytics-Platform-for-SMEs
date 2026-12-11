import { Global, Module } from '@nestjs/common';
import { RevocationService } from './revocation.service';
import { InternalRevokedUsersController } from './internal-revoked-users.controller';

// 10/12/2026: thay RedisModule (bo Redis khoi he thong) - xem revocation.service.ts.
@Global()
@Module({
  controllers: [InternalRevokedUsersController],
  providers: [RevocationService],
  exports: [RevocationService],
})
export class RevocationModule {}
