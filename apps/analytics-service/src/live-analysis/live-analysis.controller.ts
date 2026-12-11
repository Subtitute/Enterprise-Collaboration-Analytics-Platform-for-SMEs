import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '@app/common-guard';
import { AuthContext, PERMISSIONS } from '@app/common-dto';
import { AnalyticsService, toAnalyticsCaller } from '../analytics/analytics.service';
import { LiveAnalysisService } from './live-analysis.service';

/** 11/12/2026: thay GET/POST /analytics/ai-insights (bam nut) - doc ban phan tich nen moi nhat. */
@ApiTags('Analytics')
@ApiBearerAuth()
@RequirePermissions(PERMISSIONS.ANALYTICS_VIEW)
@Controller('analytics')
export class LiveAnalysisController {
  constructor(
    private readonly liveAnalysis: LiveAnalysisService,
    private readonly analyticsService: AnalyticsService,
  ) {}

  @ApiOperation({
    summary:
      'Phan tich nen moi nhat: nhan xet (AI neu co khoa, khong thi theo quy tac) cho to chuc hoac phong ban cua Manager + du bao tu huan luyen cua ml-service (doanh thu, deal, viec tre han, bat thuong)',
  })
  @Get('live-analysis')
  async getLiveAnalysis(@CurrentUser('organizationId') organizationId: string, @CurrentUser() user: AuthContext) {
    const scopeDepartmentId = await this.analyticsService.resolveDepartmentScope(organizationId, toAnalyticsCaller(user));
    const permissions = user.permissions ?? [];
    return this.liveAnalysis.getView(organizationId, scopeDepartmentId, {
      deals: permissions.includes(PERMISSIONS.DEAL_VIEW),
      anomalies: permissions.includes(PERMISSIONS.ML_VIEW),
    });
  }
}
