import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AiInsightsResult, AiInsightsService, AnomalyInput } from '../ai-insights/ai-insights.service';
import { AnalyticsGateway } from '../realtime/analytics.gateway';
import { LiveAnalysisView, MlPredictions } from './live-analysis.types';

const ORG_SCOPE = 'org';

/** Phan du bao duoc xem theo quyen cua nguoi goi. */
export interface ViewAccess {
  deals: boolean;
  anomalies: boolean;
}
// Chi lam moi pham vi con duoc xem trong 7 ngay (Manager nghi viec/doi phong khong de lai viec chay vo ich).
const ACTIVE_SCOPE_DAYS = 7;

/**
 * 11/12/2026: phan tich nen cho trang Phan tich - khong con nut "Tao nhan xet AI"/"Quet bat thuong".
 * - Su kien cong viec/du an (KafkaConsumerService) va ket qua du bao ml-service (ml.events) danh dau to chuc
 *   "can lam moi"; cu ANALYSIS_REFRESH_SECONDS lai dung lai nhan xet cho moi pham vi con duoc xem (AI neu co
 *   khoa, khong thi theo quy tac), luu vao analysis_snapshots va bao trang dang mo qua WebSocket
 *   ('analytics:analysis-updated') de tai lai.
 * - Lan xem dau tien cua 1 pham vi: tra ngay ban theo quy tac, ban AI tao ngay sau do o nen.
 * - Du bao ml-service luu nguyen ban o ml_predictions, loc theo pham vi/quyen luc doc (getView()).
 * Danh dau "can lam moi" nam trong bo nho - khoi dong lai thi pham vi cu van co ban da luu, lam moi o su kien ke tiep.
 */
@Injectable()
export class LiveAnalysisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LiveAnalysisService.name);
  private readonly dirty = new Set<string>();
  private readonly inFlight = new Map<string, Promise<AiInsightsResult>>();
  private timer?: ReturnType<typeof setInterval>;
  private refreshing = false;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly aiInsights: AiInsightsService,
    private readonly gateway: AnalyticsGateway,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit(): void {
    const seconds = this.configService.get<number>('analysis.refreshSeconds') ?? 300;
    this.timer = setInterval(() => void this.refreshDirty(), seconds * 1000);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  markDirty(organizationId: string): void {
    this.dirty.add(organizationId);
  }

  /** Luu ket qua moi nhat (bo qua ban cu hon den tre) roi danh dau can lam moi nhan xet. */
  async saveMlPredictions(organizationId: string, payload: MlPredictions): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO ml_predictions (organization_id, payload, generated_at) VALUES ($1, $2, $3)
       ON CONFLICT (organization_id) DO UPDATE SET payload = EXCLUDED.payload, generated_at = EXCLUDED.generated_at
       WHERE ml_predictions.generated_at <= EXCLUDED.generated_at`,
      [organizationId, JSON.stringify(payload), payload.generatedAt],
    );
    this.markDirty(organizationId);
  }

  async getView(organizationId: string, scopeDepartmentId: string | undefined, access: ViewAccess): Promise<LiveAnalysisView> {
    const scopeKey = scopeDepartmentId ?? ORG_SCOPE;
    // 11/12/2026: boc UPDATE ... RETURNING trong CTE - voi UPDATE, driver postgres cua TypeORM tra [rows, rowCount]
    // (khong phai rows) nen truoc day luon coi nhu chua co ban luu va goi LLM lai moi lan xem trang.
    const rows = await this.dataSource.query<{ payload: AiInsightsResult }[]>(
      `WITH viewed AS (
         UPDATE analysis_snapshots SET last_viewed_at = now() WHERE organization_id = $1 AND scope_key = $2 RETURNING payload
       ) SELECT payload FROM viewed`,
      [organizationId, scopeKey],
    );
    let snapshot = rows[0]?.payload;
    if (!snapshot) {
      snapshot = await this.rebuild(organizationId, scopeKey, false);
      if (this.aiInsights.hasLlm()) {
        void this.rebuild(organizationId, scopeKey, true)
          .then(() => this.gateway.emitAnalysisUpdated(organizationId, [scopeKey]))
          .catch((err: Error) => this.logger.warn(`Tao nhan xet AI lan dau loi (${organizationId}/${scopeKey}): ${err.message}`));
      }
    }
    return { ...snapshot, predictions: await this.loadPredictions(organizationId, scopeDepartmentId, access) };
  }

  /** Chay theo chu ky - cong khai de kiem thu. */
  async refreshDirty(): Promise<void> {
    if (this.refreshing) return;
    this.refreshing = true;
    try {
      const organizations = [...this.dirty];
      this.dirty.clear();
      for (const organizationId of organizations) {
        try {
          const rows = await this.dataSource.query<{ scope_key: string }[]>(
            `SELECT scope_key FROM analysis_snapshots
             WHERE organization_id = $1 AND last_viewed_at > now() - make_interval(days => $2)`,
            [organizationId, ACTIVE_SCOPE_DAYS],
          );
          const scopes = rows.map((row) => row.scope_key);
          for (const scopeKey of scopes) await this.rebuild(organizationId, scopeKey, true);
          this.gateway.emitAnalysisUpdated(organizationId, scopes);
        } catch (err) {
          this.dirty.add(organizationId);
          this.logger.warn(`Lam moi phan tich nen loi (${organizationId}), thu lai o chu ky sau: ${(err as Error).message}`);
        }
      }
    } finally {
      this.refreshing = false;
    }
  }

  private rebuild(organizationId: string, scopeKey: string, useLlm: boolean): Promise<AiInsightsResult> {
    const key = `${organizationId}:${scopeKey}:${useLlm}`;
    const running = this.inFlight.get(key);
    if (running) return running;
    const task = (async () => {
      const scopeDepartmentId = scopeKey === ORG_SCOPE ? undefined : scopeKey;
      const predictions = await this.loadPredictions(organizationId, scopeDepartmentId, { deals: false, anomalies: true });
      const anomalies: AnomalyInput[] = (predictions?.anomalies.items ?? []).map(({ metrics, topDeviation }) => ({ metrics, topDeviation }));
      const snapshot = await this.aiInsights.buildInsights(organizationId, scopeDepartmentId, anomalies, useLlm);
      await this.dataSource.query(
        `INSERT INTO analysis_snapshots (organization_id, scope_key, payload, generated_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (organization_id, scope_key) DO UPDATE SET payload = EXCLUDED.payload, generated_at = EXCLUDED.generated_at`,
        [organizationId, scopeKey, JSON.stringify(snapshot), snapshot.generatedAt],
      );
      return snapshot;
    })().finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, task);
    return task;
  }

  /**
   * Pham vi phong ban: chi viec co rui ro va nhan vien bat thuong thuoc phong do (dim_user). Deal chi hien o pham vi to chuc cho nguoi
   * co quyen deal:view, nhan vien bat thuong chi cho nguoi co quyen ml:view (nhu khi con goi /ml/anomalies); doanh
   * thu ban hang hien nhu bieu do ban hang san co cua trang.
   */
  private async loadPredictions(
    organizationId: string,
    scopeDepartmentId: string | undefined,
    access: ViewAccess,
  ): Promise<MlPredictions | null> {
    const rows = await this.dataSource.query<{ payload: MlPredictions }[]>(
      `SELECT payload FROM ml_predictions WHERE organization_id = $1`,
      [organizationId],
    );
    const predictions = rows[0]?.payload;
    if (!predictions) return null;
    const result: MlPredictions = {
      ...predictions,
      deals: access.deals ? predictions.deals : null,
      anomalies: access.anomalies ? predictions.anomalies : { sampleSize: predictions.anomalies.sampleSize, items: [] },
    };
    if (!scopeDepartmentId) return result;

    const members = new Set(
      (
        await this.dataSource.query<{ user_id: string }[]>(
          `SELECT user_id FROM dim_user WHERE organization_id = $1 AND department_id = $2`,
          [organizationId, scopeDepartmentId],
        )
      ).map((row) => row.user_id),
    );
    const tasks = predictions.tasks.items.filter((item) => item.assigneeId && members.has(item.assigneeId));
    const anomalies = result.anomalies.items.filter((item) => members.has(item.userId));
    return {
      ...result,
      // 11/12/2026: pipeline la so cua ca to chuc (fact_deals khong co nguoi phu trach) - an o pham vi phong ban,
      // tranh lo ten/gia tri deal ngoai pham vi CRM cua truong phong.
      deals: null,
      tasks: { ...predictions.tasks, lateRate: null, overdueOpen: null, upcomingCount: null, items: tasks },
      anomalies: { sampleSize: members.size, items: anomalies },
    };
  }
}
