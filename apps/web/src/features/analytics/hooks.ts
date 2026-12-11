import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/stores/toast.store';
import { extractErrorMessage } from '@/lib/api-client';
import { connectAnalyticsSocket, disconnectAnalyticsSocket } from '@/lib/socket';
import { useAuthStore } from '@/stores/auth.store';
import { t } from '@/i18n';
import type { DateRangeOption, DrillDownScope } from '@/types';
import {
  fetchDocumentActivity,
  fetchDrillDown,
  fetchLiveAnalysis,
  fetchProductSalesTrend,
  fetchProjectProgress,
  fetchTopProducts,
} from './api';

// 28/07/2026: them tham so departmentId (tuy chon) cho bo loc "Phong ban" tren trang Bao cao &
// Phan tich - dua vao queryKey de moi lua chon phong ban duoc cache rieng.
export function useProjectProgressQuery(range: DateRangeOption = '30d', departmentId?: string) {
  return useQuery({
    queryKey: ['analytics', 'project-progress', range, departmentId ?? null],
    queryFn: () => fetchProjectProgress(range, departmentId),
  });
}

export function useDocumentActivityQuery(range: DateRangeOption) {
  return useQuery({ queryKey: ['analytics', 'document-activity', range], queryFn: () => fetchDocumentActivity(range) });
}

const LIVE_ANALYSIS_KEY = ['analytics', 'live-analysis'] as const;

/**
 * 11/12/2026: phan tich nen - doc ban moi nhat ngay khi vao trang (khong con nut bam). Backend bao
 * 'analytics:analysis-updated' qua /ws/analytics moi khi lam moi -> tai lai; them tai lai moi 5 phut phong
 * khi mat ket noi WebSocket.
 */
export function useLiveAnalysisQuery() {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);

  useEffect(() => {
    if (!accessToken) return;
    const socket = connectAnalyticsSocket(accessToken);
    const onUpdated = () => void queryClient.invalidateQueries({ queryKey: LIVE_ANALYSIS_KEY });
    socket.on('analytics:analysis-updated', onUpdated);
    return () => {
      socket.off('analytics:analysis-updated', onUpdated);
      disconnectAnalyticsSocket();
    };
  }, [accessToken, queryClient]);

  return useQuery({ queryKey: LIVE_ANALYSIS_KEY, queryFn: fetchLiveAnalysis, refetchInterval: 5 * 60_000 });
}

// 24/09/2026: Layer 2 Diagnostic drill-down - cung dung useMutation (khong phai useQuery) mac du
// la 1 GET (hanh dong THEO YEU CAU nguoi dung bam vao 1 thanh bieu do, khong phai 1 filter thuong
// truc can auto-refetch).
export function useDrillDownMutation() {
  return useMutation({
    mutationFn: ({ scope, scopeId, range }: { scope: DrillDownScope; scopeId: string; range: DateRangeOption }) =>
      fetchDrillDown(scope, scopeId, range),
    onError: (error) => toast.error(t('analytics:hooks.drillDownError'), extractErrorMessage(error)),
  });
}

// 16/10/2026: khoi "Xu huong thi truong" moi tren trang Bao cao & Phan tich - dung useQuery (tu
// dong goi lai) vi day la 2 bieu do thuong, cung chung bo loc khoang thoi gian (range) co san cua trang,
// mirror dung useProjectProgressQuery()/useDocumentActivityQuery().
export function useProductSalesTrendQuery(range: DateRangeOption = '30d') {
  return useQuery({ queryKey: ['analytics', 'product-sales-trend', range], queryFn: () => fetchProductSalesTrend(range) });
}

export function useTopProductsQuery(range: DateRangeOption = '30d', limit = 5) {
  return useQuery({ queryKey: ['analytics', 'top-products', range, limit], queryFn: () => fetchTopProducts(range, limit) });
}
