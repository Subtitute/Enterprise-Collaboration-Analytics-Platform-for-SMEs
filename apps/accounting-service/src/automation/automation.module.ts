import { Module } from '@nestjs/common';
import { ChartModule } from '../chart/chart.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { VouchersModule } from '../vouchers/vouchers.module';
import { AutoDocumentsService } from './auto-documents.service';
import { AccountingConsumer } from './accounting.consumer';

// 10/12/2026: chung tu tu dong tu su kien CRM, kho, luong.
@Module({
  imports: [ChartModule, InvoicesModule, VouchersModule],
  providers: [AutoDocumentsService, AccountingConsumer],
})
export class AutomationModule {}
