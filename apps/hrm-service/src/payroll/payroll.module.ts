import { Module } from '@nestjs/common';
import { OutboxModule } from '../outbox/outbox.module';
import { PayrollController } from './payroll.controller';
import { PayrollService } from './payroll.service';
import { PayrollSettingsService } from './payroll-settings.service';

/** 10/12/2026: module tinh luong nam trong hrm-service (khong tach service/CSDL rieng). */
@Module({
  imports: [OutboxModule],
  providers: [PayrollService, PayrollSettingsService],
  controllers: [PayrollController],
  // 11/12/2026: thung rac HRM (HrmTrashHandlers) can PayrollSettingsService.
  exports: [PayrollService, PayrollSettingsService],
})
export class PayrollModule {}
