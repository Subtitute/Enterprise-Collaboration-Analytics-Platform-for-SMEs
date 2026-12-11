import { Module } from '@nestjs/common';
import { ChartModule } from '../chart/chart.module';
import { VouchersModule } from '../vouchers/vouchers.module';
import { BankService } from './bank.service';
import { BankController } from './bank.controller';

// 10/12/2026: ngan hang va doi soat sao ke.
@Module({
  imports: [ChartModule, VouchersModule],
  providers: [BankService],
  controllers: [BankController],
})
export class BankModule {}
