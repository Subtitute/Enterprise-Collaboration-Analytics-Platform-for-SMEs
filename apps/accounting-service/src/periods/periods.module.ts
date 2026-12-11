import { Module } from '@nestjs/common';
import { ChartModule } from '../chart/chart.module';
import { VouchersModule } from '../vouchers/vouchers.module';
import { PeriodsService } from './periods.service';
import { PeriodsController } from './periods.controller';

// 10/12/2026: ky ke toan, ket chuyen, so du dau ky.
@Module({
  imports: [ChartModule, VouchersModule],
  providers: [PeriodsService],
  controllers: [PeriodsController],
})
export class PeriodsModule {}
