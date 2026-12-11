import { Module } from '@nestjs/common';
import { ChartService } from './chart.service';
import { ChartController } from './chart.controller';

// 10/12/2026: danh muc ke toan (tai khoan, doi tuong cong no, cau hinh).
@Module({
  providers: [ChartService],
  controllers: [ChartController],
  exports: [ChartService],
})
export class ChartModule {}
