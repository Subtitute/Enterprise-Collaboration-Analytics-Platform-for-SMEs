import { Module } from '@nestjs/common';
import { OutboxModule } from '../outbox/outbox.module';
import { ContractsController } from './contracts.controller';
import { ContractsService } from './contracts.service';

/** 10/12/2026: hop dong lao dong (Technical_Spec.md muc 33). */
@Module({
  imports: [OutboxModule],
  providers: [ContractsService],
  controllers: [ContractsController],
  exports: [ContractsService],
})
export class ContractsModule {}
