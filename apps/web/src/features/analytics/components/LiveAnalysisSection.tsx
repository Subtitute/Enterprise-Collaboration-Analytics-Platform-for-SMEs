import React from 'react';
import { useTranslation } from 'react-i18next';
import { BarChartIcon } from '@/components/ui/Icons';
import { QueryState } from '@/components/ui/QueryState';
import { Spinner } from '@/components/ui/Spinner';
import { formatDateTime } from '@/lib/utils';
import type { DrillDownScope, InsightScope, LiveAnalysis } from '@/types';
import { AiInsightsChart } from './AiInsightsChart';
import { AiInsightCard } from './AiInsightCard';

export interface LiveAnalysisSectionProps {
  data: LiveAnalysis | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  resolveLabel: (scope: InsightScope, scopeId: string | null) => string;
  onDrillDown: (scope: DrillDownScope, scopeId: string) => void;
}

/**
 * 11/12/2026: thay AiAssistantSection (chon ky + nut "Tao tom tat bao cao") - ban nhan xet chay nen, hien ngay khi vao
 * trang va tu tai lai khi backend lam moi (useLiveAnalysisQuery). Ghi ro ai viet nhan xet: nha cung cap AI hoac
 * "theo quy tac" khi chua co khoa AI.
 */
export const LiveAnalysisSection = React.memo(function LiveAnalysisSection({
  data,
  isLoading,
  isError,
  onRetry,
  resolveLabel,
  onDrillDown,
}: LiveAnalysisSectionProps) {
  const { t } = useTranslation();

  return (
    <div className="bg-surface rounded-radius-md border border-border-subtle hover:border-border-strong p-5 shadow-none transition-colors">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-radius-md bg-accent-soft text-accent">
            <BarChartIcon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] leading-[22px] font-semibold text-text-primary">{t('analytics:aiInsight.title')}</h3>
              <span className="inline-flex items-center h-[22px] rounded-[2px] bg-info-soft px-2 text-[11px] font-semibold text-info">
                {t('analytics:aiInsight.badge')}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] leading-[20px] text-text-secondary">{t('analytics:aiInsight.subtitle')}</p>
          </div>
        </div>
        {data && (
          <div className="text-[12px] leading-[18px] text-text-secondary sm:text-right">
            <p className="font-mono tabular-nums">{t('analytics:aiInsight.updatedAt', { time: formatDateTime(data.generatedAt) })}</p>
            <p>{t('analytics:aiInsight.sourceLabel', { source: t(`analytics:aiInsight.source.${data.source}`, { defaultValue: data.source }) })}</p>
          </div>
        )}
      </div>

      <div className="mt-4 pt-3.5 border-t border-border-subtle">
        <QueryState
          isLoading={isLoading}
          isError={isError}
          onRetry={onRetry}
          loadingFallback={
            <div className="flex h-[160px] items-center justify-center">
              <Spinner />
            </div>
          }
          errorTitle={t('analytics:aiInsight.errorTitle')}
        >
          {data && (
            <div className="space-y-4">
              <div className="rounded-radius-md bg-canvas p-4 border border-border-subtle">
                <AiInsightsChart
                  candidates={data.candidates}
                  insights={data.insights}
                  resolveLabel={resolveLabel}
                  onDrillDown={onDrillDown}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {data.insights.map((insight, index) => (
                  <AiInsightCard
                    key={`${insight.scope}-${insight.scopeId ?? 'org'}-${index}`}
                    insight={insight}
                    index={index}
                    scopeLabel={resolveLabel(insight.scope, insight.scopeId)}
                  />
                ))}
              </div>
            </div>
          )}
        </QueryState>
      </div>
    </div>
  );
});
