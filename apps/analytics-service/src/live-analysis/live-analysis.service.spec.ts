import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { AiInsightsResult, AiInsightsService } from '../ai-insights/ai-insights.service';
import { AnalyticsGateway } from '../realtime/analytics.gateway';
import { LiveAnalysisService } from './live-analysis.service';
import { MlPredictions } from './live-analysis.types';

/** 11/12/2026: phan tich nen - DataSource gia lap theo cau SQL, AiInsightsService/Gateway la mock. */
describe('LiveAnalysisService', () => {
  const SNAPSHOT: AiInsightsResult = { range: '30d', generatedAt: '2026-12-11T01:00:00.000Z', source: 'rules', insights: [], candidates: [] };
  const PREDICTIONS: MlPredictions = {
    generatedAt: '2026-12-11T02:00:00.000Z',
    revenue: { method: 'none', historyDays: 0, last30: 0, next30: 0, wape: null, series: [] },
    deals: { method: 'stage', trainedOn: 0, winRate: null, openCount: 1, pipelineWeighted: 5, pipelineOpenValue: 10, items: [] },
    tasks: {
      method: 'rule',
      trainedOn: 0,
      lateRate: 0.3,
      overdueOpen: 2,
      upcomingCount: 2,
      items: [
        { taskId: 't-a', projectId: 'p', title: 'A', assigneeId: 'u-in', dueDate: '2026-12-15', risk: 0.8 },
        { taskId: 't-b', projectId: 'p', title: 'B', assigneeId: 'u-out', dueDate: '2026-12-15', risk: 0.7 },
      ],
    },
    anomalies: {
      sampleSize: 10,
      items: [
        { userId: 'u-out', metrics: { totalTasks: 1, completionRate: 0, overdueTasks: 1, attendanceRate: 10 }, topDeviation: { metric: 'attendanceRate', value: 10, teamAverage: 80, direction: 'down' } },
      ],
    },
  };

  let snapshots: Map<string, { payload: AiInsightsResult; viewedRecently: boolean }>;
  let predictions: MlPredictions | null;
  let query: jest.Mock;
  let aiInsights: { buildInsights: jest.Mock; hasLlm: jest.Mock };
  let gateway: { emitAnalysisUpdated: jest.Mock };
  let service: LiveAnalysisService;
  const ALL = { deals: true, anomalies: true };

  beforeEach(() => {
    snapshots = new Map();
    predictions = PREDICTIONS;
    query = jest.fn(async (sql: string, params: unknown[]) => {
      // 11/12/2026: UPDATE tran (khong boc CTE) tra [rows, rowCount] nhu driver postgres cua TypeORM.
      if (sql.includes('UPDATE analysis_snapshots')) {
        const row = snapshots.get(`${params[0]}:${params[1]}`);
        const rows = row ? [{ payload: row.payload }] : [];
        return sql.trimStart().startsWith('WITH') ? rows : [rows, rows.length];
      }
      if (sql.startsWith('INSERT INTO analysis_snapshots')) {
        snapshots.set(`${params[0]}:${params[1]}`, { payload: JSON.parse(params[2] as string), viewedRecently: true });
        return [];
      }
      if (sql.includes('SELECT scope_key FROM analysis_snapshots')) {
        return [...snapshots.entries()]
          .filter(([key, row]) => key.startsWith(`${params[0]}:`) && row.viewedRecently)
          .map(([key]) => ({ scope_key: key.split(':')[1] }));
      }
      if (sql.startsWith('SELECT payload FROM ml_predictions')) return predictions ? [{ payload: predictions }] : [];
      if (sql.startsWith('SELECT user_id FROM dim_user')) return [{ user_id: 'u-in' }];
      return [];
    });
    aiInsights = {
      buildInsights: jest.fn(async (_org: string, _dept: string | undefined, _anomalies: unknown[], useLlm: boolean) => ({
        ...SNAPSHOT,
        source: useLlm ? 'claude' : 'rules',
      })),
      hasLlm: jest.fn().mockReturnValue(true),
    };
    gateway = { emitAnalysisUpdated: jest.fn() };
    service = new LiveAnalysisService(
      { query } as unknown as DataSource,
      aiInsights as unknown as AiInsightsService,
      gateway as unknown as AnalyticsGateway,
      { get: jest.fn() } as unknown as ConfigService,
    );
  });

  it('lan xem dau: tra ngay ban theo quy tac, ban AI tao ngay sau o nen roi bao trang tai lai', async () => {
    const view = await service.getView('org-1', undefined, ALL);

    expect(view.source).toBe('rules');
    expect(view.predictions?.deals).not.toBeNull();
    await new Promise((resolve) => setImmediate(resolve));
    expect(aiInsights.buildInsights).toHaveBeenLastCalledWith('org-1', undefined, [expect.objectContaining({ topDeviation: expect.anything() })], true);
    expect(snapshots.get('org-1:org')?.payload.source).toBe('claude');
    expect(gateway.emitAnalysisUpdated).toHaveBeenCalledWith('org-1', ['org']);
  });

  it('da co ban luu: tra ban luu, khong tao lai', async () => {
    snapshots.set('org-1:org', { payload: { ...SNAPSHOT, source: 'gemini' }, viewedRecently: true });

    const view = await service.getView('org-1', undefined, ALL);

    expect(view.source).toBe('gemini');
    expect(aiInsights.buildInsights).not.toHaveBeenCalled();
  });

  // 11/12/2026: pipeline cua ca to chuc luon an o pham vi phong ban (ke ca khi co quyen deal:view).
  it('pham vi phong ban: chi viec/nhan vien cua phong, an so tong va pipeline cua to chuc', async () => {
    snapshots.set('org-1:dept-1', { payload: SNAPSHOT, viewedRecently: true });

    const view = await service.getView('org-1', 'dept-1', ALL);

    expect(view.predictions?.deals).toBeNull();
    expect(view.predictions?.tasks.items.map((t) => t.taskId)).toEqual(['t-a']);
    expect(view.predictions?.tasks).toMatchObject({ lateRate: null, overdueOpen: null, upcomingCount: null });
    expect(view.predictions?.anomalies).toEqual({ sampleSize: 1, items: [] });
  });

  it('chua co du bao ml-service thi predictions = null', async () => {
    predictions = null;
    snapshots.set('org-1:org', { payload: SNAPSHOT, viewedRecently: true });

    expect((await service.getView('org-1', undefined, ALL)).predictions).toBeNull();
  });

  it('khong co quyen ml:view thi khong thay nhan vien bat thuong', async () => {
    snapshots.set('org-1:org', { payload: SNAPSHOT, viewedRecently: true });

    const view = await service.getView('org-1', undefined, { deals: true, anomalies: false });

    expect(view.predictions?.anomalies).toEqual({ sampleSize: 10, items: [] });
  });

  it('luu du bao moi va lam moi theo chu ky moi pham vi con duoc xem cua to chuc', async () => {
    snapshots.set('org-1:org', { payload: SNAPSHOT, viewedRecently: true });
    snapshots.set('org-1:dept-1', { payload: SNAPSHOT, viewedRecently: true });
    snapshots.set('org-1:dept-old', { payload: SNAPSHOT, viewedRecently: false });

    await service.saveMlPredictions('org-1', PREDICTIONS);
    await service.refreshDirty();

    expect(query.mock.calls[0][0]).toContain('INSERT INTO ml_predictions');
    expect(aiInsights.buildInsights.mock.calls.map((call) => [call[1], call[3]])).toEqual([
      [undefined, true],
      ['dept-1', true],
    ]);
    expect(gateway.emitAnalysisUpdated).toHaveBeenCalledWith('org-1', ['org', 'dept-1']);
    // Da xu ly -> chu ky sau khong lam lai.
    await service.refreshDirty();
    expect(aiInsights.buildInsights).toHaveBeenCalledTimes(2);
  });

  it('lam moi loi thi giu danh dau de thu lai o chu ky sau', async () => {
    snapshots.set('org-1:org', { payload: SNAPSHOT, viewedRecently: true });
    aiInsights.buildInsights.mockRejectedValueOnce(new Error('db tam loi'));
    service.markDirty('org-1');

    await service.refreshDirty();
    await service.refreshDirty();

    expect(aiInsights.buildInsights).toHaveBeenCalledTimes(2);
    expect(gateway.emitAnalysisUpdated).toHaveBeenCalledTimes(1);
  });
});
