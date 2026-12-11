import { Module } from '@nestjs/common';
import { ChartModule } from '../chart/chart.module';
import { ReportsService } from './reports.service';
import { ReportsController } from './reports.controller';

// 10/12/2026: so sach va bao cao tai chinh.
@Module({
  imports: [ChartModule],
  providers: [ReportsService],
  controllers: [ReportsController],
  exports: [ReportsService],
})
export class ReportsModule {}
