import { Module } from '@nestjs/common';
import { AiInsightsModule } from '../ai-insights/ai-insights.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { LiveAnalysisController } from './live-analysis.controller';
import { LiveAnalysisService } from './live-analysis.service';

// 11/12/2026: phan tich nen - KafkaModule dung LiveAnalysisService de danh dau/luu du bao (xem live-analysis.service.ts).
@Module({
  imports: [AnalyticsModule, AiInsightsModule, RealtimeModule],
  controllers: [LiveAnalysisController],
  providers: [LiveAnalysisService],
  exports: [LiveAnalysisService],
})
export class LiveAnalysisModule {}
