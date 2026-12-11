import { apiClient } from '@/lib/api-client';
import { unwrapList } from '@/lib/utils';
import type {
  DateRangeOption,
  DocumentActivityPoint,
  DrillDownResult,
  DrillDownScope,
  LiveAnalysis,
  ProductSalesTrendPoint,
  ProjectProgressItem,
  TopProduct,
} from '@/types';

// Analytics Service co tinh khong luu ten du an (chi projectId) - features/analytics/AnalyticsPage.tsx
// se join voi src/hooks/useOrgProjects.ts (GET /projects) de hien thi ten thay vi id tho.
// Backend tra ve { projectId, tasksCreated, tasksCompleted, completionRate }[] - doi ten sang
// { projectId, totalTasks, completedTasks, progress } de khop voi ProjectProgressChart/Table hien co.
// 28/07/2026: them tham so departmentId (tuy chon) cho GET /analytics/project-progress, theo dung
// pattern spread co dieu kien cua fetchTaskStatusBreakdown (features/dashboard/api.ts).
export async function fetchProjectProgress(range: DateRangeOption = '30d', departmentId?: string): Promise<ProjectProgressItem[]> {
  const { data } = await apiClient.get('/analytics/project-progress', {
    params: { range, ...(departmentId ? { departmentId } : {}) },
  });
  const rows = unwrapList<{
    projectId: string;
    tasksCreated: number;
    tasksCompleted: number;
    completionRate: number;
  }>(data);
  return rows.map((r) => ({
    projectId: r.projectId,
    totalTasks: r.tasksCreated,
    completedTasks: r.tasksCompleted,
    progress: r.completionRate,
  }));
}

// Backend tra ve { date, filesUploaded, filesShared }[] (khong co khai niem "tai xuong") -
// doi ten sang { date, uploads, shares } de khop voi DocumentActivityChart hien co.
export async function fetchDocumentActivity(range: DateRangeOption = '30d'): Promise<DocumentActivityPoint[]> {
  const { data } = await apiClient.get('/analytics/document-activity', { params: { range } });
  const rows = unwrapList<{ date: string; filesUploaded: number; filesShared: number }>(data);
  return rows.map((r) => ({ date: r.date, uploads: r.filesUploaded, shares: r.filesShared }));
}

// 28/07/2026: tinh nang "Nhan xet AI" - theo yeu cau (nut bam), khong tu dong goi khi vao trang,
// de tranh ton han ngach Gemini/Groq API mien phi (xem ly do day du tai AnalyticsPage.tsx).
// 11/12/2026: phan tich nen - thay GET/POST /analytics/ai-insights (bam nut) va POST /ml/anomalies. Backend tu lam
// moi khi co du lieu moi; trang chi doc ban moi nhat (xem useLiveAnalysisQuery()).
export async function fetchLiveAnalysis(): Promise<LiveAnalysis> {
  const { data } = await apiClient.get('/analytics/live-analysis');
  return data;
}

// 24/09/2026: Layer 2 Diagnostic - bam vao 1 thanh trong AiInsightsChart.tsx (scope/scopeId cua
// chinh StructuredInsight/candidate dang hien thi) se goi endpoint nay - xem
// apps/analytics-service/src/analytics/analytics.service.ts getDrillDown().
export async function fetchDrillDown(scope: DrillDownScope, scopeId: string, range: DateRangeOption): Promise<DrillDownResult> {
  const { data } = await apiClient.get('/analytics/drill-down', { params: { scope, scopeId, range } });
  return data;
}

// 16/10/2026: 2 endpoint moi phuc vu phan tich xu huong thi truong (Danh muc san pham + Kho,
// Technical_Spec.md muc 22) - dung lai dung quyen analytics:view cua ca trang, khong them gi moi
// o tang phan quyen. unwrapList() ho tro truong hop response tra ve mang tho hoac { data: [] }.
// Backend analytics-service chi chap nhan range '7d' | '30d' (khong co 'quarter', nem 400
// INVALID_RANGE_NO_QUARTER neu gui quarter len). Chuan hoa quarter -> 30d de bo loc trang khong
// danh sup 2 bieu do san pham.
export async function fetchProductSalesTrend(range: DateRangeOption = '30d'): Promise<ProductSalesTrendPoint[]> {
  const safeRange = range === 'quarter' ? '30d' : range;
  try {
    const { data } = await apiClient.get('/analytics/product-sales-trend', { params: { range: safeRange } });
    return unwrapList<ProductSalesTrendPoint>(data);
  } catch {
    return [];
  }
}

// productId/categoryId la UUID tho (Analytics Service khong luu ten san pham) - AnalyticsPage.tsx
// tu resolve ten qua GET /products (useProductsQuery, features/inventory/hooks.ts), mirror dung
// cach useProjectNameMap() dang lam cho ProjectProgressChart/Table o tren.
export async function fetchTopProducts(range: DateRangeOption = '30d', limit = 5): Promise<TopProduct[]> {
  const safeRange = range === 'quarter' ? '30d' : range;
  try {
    const { data } = await apiClient.get('/analytics/top-products', { params: { range: safeRange, limit } });
    return unwrapList<TopProduct>(data);
  } catch {
    return [];
  }
}

