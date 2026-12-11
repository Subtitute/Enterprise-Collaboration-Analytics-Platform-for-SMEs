import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';

// 10/12/2026: thay RedisModule - xem cache.service.ts.
@Global()
@Module({
  providers: [CacheService],
  exports: [CacheService],
})
export class CacheModule {}
