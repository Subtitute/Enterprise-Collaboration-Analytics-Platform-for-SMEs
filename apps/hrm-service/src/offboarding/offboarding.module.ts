import { Module } from '@nestjs/common';
import { ContractsModule } from '../contracts/contracts.module';
import { LeaveRequestsModule } from '../leave-requests/leave-requests.module';
import { OutboxModule } from '../outbox/outbox.module';
import { WorkCalendarModule } from '../work-calendar/work-calendar.module';
import { OffboardingController } from './offboarding.controller';
import { OffboardingService } from './offboarding.service';

/** 10/12/2026: quy trinh nghi viec (Technical_Spec.md muc 33). */
@Module({
  imports: [OutboxModule, ContractsModule, LeaveRequestsModule, WorkCalendarModule],
  providers: [OffboardingService],
  controllers: [OffboardingController],
})
export class OffboardingModule {}
