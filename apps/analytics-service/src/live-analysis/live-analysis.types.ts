import { AiInsightsResult, AnomalyInput } from '../ai-insights/ai-insights.service';

/**
 * 11/12/2026: payload su kien ml.predictions_updated do ml-service (Python, app/predictions.py + app/predict.py)
 * phat len topic ml.events - giu dong bo 2 phia khi doi truong.
 */
export interface MlPredictions {
  generatedAt: string;
  revenue: {
    method: 'ridge' | 'average' | 'none';
    historyDays: number;
    last30: number;
    next30: number;
    /** Sai so kiem tra lai tren 14 ngay cuoi (tong |sai lech| / tong thuc te), null khi khong tinh duoc. */
    wape: number | null;
    series: { date: string; actual: number | null; forecast: number | null }[];
  };
  deals: {
    method: 'logistic' | 'stage';
    trainedOn: number;
    winRate: number | null;
    openCount: number;
    pipelineWeighted: number;
    pipelineOpenValue: number;
    items: {
      dealId: string;
      title: string | null;
      value: number;
      stageName: string | null;
      stageProbability: number;
      winProbability: number;
      expectedCloseDate: string | null;
    }[];
  } | null;
  tasks: {
    method: 'logistic' | 'rule';
    trainedOn: number;
    /** 3 so tong nay la cua ca to chuc - null khi xem theo pham vi phong ban. */
    lateRate: number | null;
    overdueOpen: number | null;
    upcomingCount: number | null;
    items: { taskId: string; projectId: string | null; title: string | null; assigneeId: string | null; dueDate: string; risk: number }[];
  };
  anomalies: {
    sampleSize: number;
    items: { userId: string; metrics: AnomalyInput['metrics']; topDeviation: AnomalyInput['topDeviation'] }[];
  };
}

/** GET /analytics/live-analysis: nhan xet theo pham vi + du bao cua ml-service (da loc theo pham vi/quyen). */
export interface LiveAnalysisView extends AiInsightsResult {
  predictions: MlPredictions | null;
}
