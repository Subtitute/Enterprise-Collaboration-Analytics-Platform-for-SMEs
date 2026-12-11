import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { AlertCircleIcon } from '@/components/ui/Icons';
import { CATEGORICAL, CHART_INK } from '@/lib/chart-colors';
import { formatDate, formatDateTime } from '@/lib/utils';
import { formatDealValue } from '@/features/crm/utils';
import { useUserNameMap } from '@/hooks/useOrgUsers';
import { useProjectNameMap } from '@/hooks/useOrgProjects';
import { usePermissions } from '@/stores/auth.store';
import { PERMISSIONS } from '@/constants/permissions';
import type { AnomalyItem, MlPredictions, PredictionMethod } from '@/types';
import { isModuleEnabled, useEnabledModules } from '@/hooks/useModules';

const percent = (value: number) => Math.round(value * 100);
const money = (value: number) => formatDealValue(Math.round(value));

function formatDeviation(item: AnomalyItem['topDeviation'], value: number): string {
  return item.metric === 'overdueTasks' ? `${value}` : `${value}%`;
}

function PredictionCard({ title, method, trainedOn, children }: { title: string; method: PredictionMethod; trainedOn: number; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Card className="shadow-none border border-border-subtle hover:border-border-strong rounded-radius-md transition-colors">
      <CardHeader className="px-5 py-4 border-b border-border-subtle">
        <div>
          <CardTitle className="text-[15px] font-semibold text-text-primary">{title}</CardTitle>
          <p className="mt-0.5 text-xs text-text-secondary">{t(`analytics:prediction.method.${method}`, { count: trainedOn })}</p>
        </div>
      </CardHeader>
      <CardContent className="p-5 space-y-3">{children}</CardContent>
    </Card>
  );
}

function RevenueCard({ revenue }: { revenue: MlPredictions['revenue'] }) {
  const { t } = useTranslation();
  return (
    <PredictionCard title={t('analytics:prediction.revenue.title')} method={revenue.method} trainedOn={revenue.historyDays}>
      <p className="font-mono text-2xl font-semibold tabular-nums text-text-primary">{money(revenue.next30)}</p>
      <p className="text-xs text-text-secondary">
        {t('analytics:prediction.revenue.last30', { value: money(revenue.last30) })}
        {revenue.wape !== null && ` · ${t('analytics:prediction.revenue.wape', { value: percent(revenue.wape) })}`}
      </p>
      {revenue.method !== 'none' && (
        <ResponsiveContainer width="100%" height={150}>
          <ComposedChart data={revenue.series} margin={{ top: 4, right: 32, left: -4, bottom: 0 }}>
            <CartesianGrid stroke={CHART_INK.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(v) => formatDate(v)}
              tick={{ fill: CHART_INK.muted, fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
              axisLine={{ stroke: CHART_INK.baseline }}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(v) => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(Number(v))}
              tick={{ fill: CHART_INK.muted, fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            <Tooltip formatter={(value) => money(Number(value))} labelFormatter={(label) => formatDate(String(label))} />
            <Area type="monotone" dataKey="actual" name={t('analytics:prediction.revenue.actual')} stroke={CATEGORICAL[0]} fill={CATEGORICAL[0]} fillOpacity={0.08} strokeWidth={1.5} dot={false} />
            <Line type="monotone" dataKey="forecast" name={t('analytics:prediction.revenue.forecast')} stroke={CATEGORICAL[0]} strokeDasharray="4 3" strokeWidth={1.5} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </PredictionCard>
  );
}

function DealsCard({ deals }: { deals: NonNullable<MlPredictions['deals']> }) {
  const { t } = useTranslation();
  return (
    <PredictionCard title={t('analytics:prediction.deals.title')} method={deals.method} trainedOn={deals.trainedOn}>
      <p className="font-mono text-2xl font-semibold tabular-nums text-text-primary">{money(deals.pipelineWeighted)}</p>
      <p className="text-xs text-text-secondary">
        {t('analytics:prediction.deals.weighted')} · {t('analytics:prediction.deals.open', { count: deals.openCount, value: money(deals.pipelineOpenValue) })}
        {deals.winRate !== null && ` · ${t('analytics:prediction.deals.winRate', { value: percent(deals.winRate) })}`}
      </p>
      {deals.items.length === 0 ? (
        <p className="text-xs text-text-secondary">{t('analytics:prediction.deals.empty')}</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {deals.items.map((deal) => (
            <li key={deal.dealId} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-text-primary">{deal.title ?? t('analytics:prediction.deals.untitled')}</p>
                <p className="text-xs text-text-secondary font-mono tabular-nums">
                  {money(deal.value)} · {t('analytics:prediction.deals.stageProbability', { value: deal.stageProbability })}
                </p>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-text-primary">{percent(deal.winProbability)}%</span>
            </li>
          ))}
        </ul>
      )}
    </PredictionCard>
  );
}

function TasksCard({ tasks }: { tasks: MlPredictions['tasks'] }) {
  const { t } = useTranslation();
  const { map: userNames } = useUserNameMap();
  const { map: projectNames } = useProjectNameMap();
  return (
    <PredictionCard title={t('analytics:prediction.tasks.title')} method={tasks.method} trainedOn={tasks.trainedOn}>
      {tasks.overdueOpen !== null && (
        <p className="text-xs text-text-secondary">
          {t('analytics:prediction.tasks.summary', { overdue: tasks.overdueOpen, upcoming: tasks.upcomingCount ?? 0 })}
          {tasks.lateRate !== null && ` · ${t('analytics:prediction.tasks.lateRate', { value: percent(tasks.lateRate) })}`}
        </p>
      )}
      {tasks.items.length === 0 ? (
        <p className="text-sm font-medium text-success">{t('analytics:prediction.tasks.empty')}</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {tasks.items.map((task) => (
            <li key={task.taskId} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-text-primary">
                  {task.title ?? t('analytics:prediction.tasks.untitled', { project: projectNames[task.projectId ?? ''] ?? t('analytics:prediction.tasks.unknownProject') })}
                </p>
                <p className="truncate text-xs text-text-secondary">
                  {(task.assigneeId && userNames[task.assigneeId]) || '—'} · {t('analytics:prediction.tasks.due', { date: formatDate(task.dueDate) })}
                </p>
              </div>
              <span className="shrink-0 rounded-[2px] bg-warning-soft px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-warning">
                {t('analytics:prediction.tasks.risk', { value: percent(task.risk) })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </PredictionCard>
  );
}

function AnomaliesCard({ anomalies }: { anomalies: MlPredictions['anomalies'] }) {
  const { t } = useTranslation();
  const { map: userNames } = useUserNameMap();
  return (
    <Card className="shadow-none border border-border-subtle hover:border-border-strong rounded-radius-md transition-colors">
      <CardHeader className="px-5 py-4 border-b border-border-subtle">
        <div>
          <CardTitle className="text-[15px] font-semibold text-text-primary">{t('analytics:anomaly.title')}</CardTitle>
          <p className="mt-0.5 text-xs text-text-secondary">{t('analytics:anomaly.subtitle')}</p>
        </div>
      </CardHeader>
      <CardContent className="p-5 space-y-3">
        {anomalies.items.length === 0 ? (
          <p className="text-sm font-medium text-success">{t('analytics:anomaly.noAnomalies', { count: anomalies.sampleSize })}</p>
        ) : (
          anomalies.items.map((item) => (
            <div key={item.userId} className="flex items-center gap-3 rounded-radius-md border border-error/20 bg-error-soft/30 p-3">
              <Avatar name={userNames[item.userId] ?? item.userId} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-text-primary">{userNames[item.userId] ?? item.userId}</p>
                <p className="text-xs text-error font-mono tabular-nums">
                  {t(`analytics:anomaly.metricLabels.${item.topDeviation.metric}`)} {formatDeviation(item.topDeviation, item.topDeviation.value)}{' '}
                  {item.topDeviation.direction === 'down' ? '↓' : '↑'}{' '}
                  {t('analytics:anomaly.teamAverageLabel', { value: formatDeviation(item.topDeviation, item.topDeviation.teamAverage) })}
                </p>
              </div>
              <AlertCircleIcon className="h-4 w-4 shrink-0 text-error" />
            </div>
          ))
        )}
        <p className="text-[11px] text-text-tertiary">{t('analytics:anomaly.sampleSizeNote', { count: anomalies.sampleSize })}</p>
      </CardContent>
    </Card>
  );
}

/**
 * 11/12/2026: thay AnomalySection (nut "Chay phat hien bat thuong") - ket qua cac mo hinh ml-service tu huan luyen
 * chay nen: du bao doanh thu, pipeline co trong so xac suat thang, viec co nguy co tre han, nhan vien bat thuong.
 * Backend da loc theo pham vi/quyen (deal = null khi khong co deal:view); the bat thuong chi hien voi ml:view.
 */
export function PredictionsSection({ predictions }: { predictions: MlPredictions | null | undefined }) {
  const { t } = useTranslation();
  const permissions = usePermissions();
  // 11/12/2026: du bao doanh thu lay tu giao dich khach hang (can Kho + CRM), pipeline deal can CRM (ECAP_MODULES).
  const enabledModules = useEnabledModules();

  if (!predictions) {
    return (
      <Card className="shadow-none border border-border-subtle rounded-radius-md">
        <CardContent className="p-5 text-xs text-text-secondary">{t('analytics:prediction.pending')}</CardContent>
      </Card>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-text-primary">{t('analytics:prediction.title')}</h3>
          <p className="text-xs text-text-secondary">{t('analytics:prediction.subtitle')}</p>
        </div>
        <p className="font-mono text-[12px] tabular-nums text-text-secondary">
          {t('analytics:prediction.generatedAt', { time: formatDateTime(predictions.generatedAt) })}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {isModuleEnabled(enabledModules, ['inventory', 'crm']) && <RevenueCard revenue={predictions.revenue} />}
        {predictions.deals && isModuleEnabled(enabledModules, 'crm') && <DealsCard deals={predictions.deals} />}
        <TasksCard tasks={predictions.tasks} />
        {permissions.includes(PERMISSIONS.ML_VIEW) && <AnomaliesCard anomalies={predictions.anomalies} />}
      </div>
    </section>
  );
}
