import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AiInsightsService } from './ai-insights.service';

// 11/12/2026: bo AiInsightsController (GET/POST /analytics/ai-insights theo nut bam) - nhan xet duoc tao nen boi
// live-analysis/ va doc qua GET /analytics/live-analysis.
@Module({
  imports: [AnalyticsModule],
  providers: [AiInsightsService],
  exports: [AiInsightsService],
})
export class AiInsightsModule {}
