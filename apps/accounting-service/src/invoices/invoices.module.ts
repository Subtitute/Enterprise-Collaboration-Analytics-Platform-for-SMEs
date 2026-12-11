import { Module } from '@nestjs/common';
import { ChartModule } from '../chart/chart.module';
import { VouchersModule } from '../vouchers/vouchers.module';
import { InvoicesService } from './invoices.service';
import { InvoicesController } from './invoices.controller';

// 10/12/2026: hoa don ban hang.
@Module({
  imports: [ChartModule, VouchersModule],
  providers: [InvoicesService],
  controllers: [InvoicesController],
  exports: [InvoicesService],
})
export class InvoicesModule {}
