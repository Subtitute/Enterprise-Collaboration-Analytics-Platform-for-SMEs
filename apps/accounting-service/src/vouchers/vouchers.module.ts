import { Module } from '@nestjs/common';
import { ChartModule } from '../chart/chart.module';
import { VouchersService } from './vouchers.service';
import { VouchersController } from './vouchers.controller';

// 10/12/2026: chung tu ke toan va ghi so cai.
@Module({
  imports: [ChartModule],
  providers: [VouchersService],
  controllers: [VouchersController],
  exports: [VouchersService],
})
export class VouchersModule {}
