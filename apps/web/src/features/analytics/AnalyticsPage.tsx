import { useMemo, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { QueryState } from '@/components/ui/QueryState';
import { Spinner } from '@/components/ui/Spinner';
import { HelpCircleIcon } from '@/components/ui/Icons';
import { useProjectNameMap } from '@/hooks/useOrgProjects';
import { useUserNameMap } from '@/hooks/useOrgUsers';
import { useAllDealsQuery } from '@/features/crm/hooks';
import { DATE_RANGE_OPTIONS } from '@/types';
import type { DateRangeOption, DrillDownScope, InsightScope } from '@/types';
// 28/07/2026: tai su dung useDepartmentsQuery da co san (dung chung o MembersPage/InviteMemberModal)
// cho bo loc "Phong ban" moi tren trang Bao cao & Phan tich, khong tao hook fetch phong ban rieng.
import { useDepartmentsQuery } from '@/features/admin/hooks';
// 16/10/2026: mirror dung cach lam tren - tai su dung useProductsQuery (Danh muc san pham + Kho,
// features/inventory/hooks.ts) de resolve ten san pham cho khoi "San pham ban chay nhat" ben
// duoi, khong tu viet lai ham fetch san pham rieng trong module Analytics.
import { useProductsQuery } from '@/features/inventory/hooks';
import { useModuleEnabled } from '@/hooks/useModules';
import { CustomFilterSelect } from '@/components/ui/CustomFilterSelect';
import { unwrapList } from '@/lib/utils';
// 26/10/2026: pham vi phong ban cua Manager (an bo loc phong ban) - xem isOrgScope ben duoi.
import { useDepartmentFilter } from '@/hooks/useDepartmentFilter';
import type { Product } from '@/types';
import {
  useDocumentActivityQuery,
  useDrillDownMutation,
  useLiveAnalysisQuery,
  useProductSalesTrendQuery,
  useProjectProgressQuery,
  useTopProductsQuery,
} from './hooks';
import { ProjectProgressChart } from './components/ProjectProgressChart';
import { ProjectProgressTable } from './components/ProjectProgressTable';
import { DocumentActivityChart } from './components/DocumentActivityChart';
import { ProductSalesTrendChart } from './components/ProductSalesTrendChart';
import { TopProductsChart } from './components/TopProductsChart';
import { DrillDownPanel } from './components/DrillDownPanel';
import { AnalyticsKpiCards } from './components/AnalyticsKpiCards';
// 11/12/2026: phan tich chay nen thay AiAssistantSection + AnomalySection (bo nut bam).
import { LiveAnalysisSection } from './components/LiveAnalysisSection';
import { PredictionsSection } from './components/PredictionsSection';

export function AnalyticsPage() {
  const { t } = useTranslation();
  const [range, setRange] = useState<DateRangeOption>('30d');
  // 28/07/2026: state cho bo loc "Phong ban" moi - '' nghia la khong loc (hanh vi toan to chuc
  // nhu truoc day). Chi truyen vao useProjectProgressQuery; useDocumentActivityQuery giu nguyen
  // vi hoat dong tai lieu khong phai du lieu theo cong viec/nguoi thuc hien nen khong loc theo
  // phong ban duoc.
  const [selectedDepartmentId, setDepartmentId] = useState('');
  const departmentsQuery = useDepartmentsQuery();
  // 26/10/2026: chi Org Admin (USER_MANAGE) chon duoc phong ban/toan to chuc - Manager luon bi
  // backend gioi han trong phong ban cua minh (AnalyticsService.resolveDepartmentScope()), nen an bo
  // loc va hien dong chu thich pham vi thay vi 1 dropdown "Tat ca phong ban" gay hieu nham.
  // 08/12/2026: theo pham vi du lieu cua vai tro - truong phong chon duoc cac phong trong pham vi (gom phong con).
  const departmentFilter = useDepartmentFilter(t('analytics:filters.allDepartments'));
  const departmentId = departmentFilter.resolve(selectedDepartmentId);

  const progressQuery = useProjectProgressQuery(range, departmentId || undefined);
  const activityQuery = useDocumentActivityQuery(range);
  // 11/12/2026: khoi deal can CRM; xu huong ban hang lay tu giao dich khach hang nen can ca Kho va CRM (ECAP_MODULES).
  const crmEnabled = useModuleEnabled('crm');
  const salesEnabled = useModuleEnabled(['inventory', 'crm']);
  const dealsQuery = useAllDealsQuery({ enabled: crmEnabled });
  const { map: projectNames } = useProjectNameMap();
  const { map: userNames } = useUserNameMap();

  // 16/10/2026: khoi "Xu huong thi truong" moi - dung CHUNG bo loc khoang thoi gian (range) da co
  // san cua trang nay, khong them bo chon rieng (tranh 2 bo loc cung y nghia gay nham lan).
  const productSalesTrendQuery = useProductSalesTrendQuery(range);
  const topProductsQuery = useTopProductsQuery(range, 5);
  // Analytics Service chi tra ve productId/categoryId tho (database-per-service) - resolve ten
  // san pham phia client qua GET /products, mirror dung useProjectNameMap() o tren.
  const productsQuery = useProductsQuery({ limit: 200 }, { enabled: salesEnabled });

  const productNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of unwrapList<Product>(productsQuery.data)) {
      map[p.id] = p.name;
    }
    return map;
  }, [productsQuery.data]);

  const topProductRows = useMemo(() => {
    return (topProductsQuery.data ?? []).map((item) => ({
      productId: item.productId,
      name: productNames[item.productId] ?? t('analytics:productSales.unnamedProduct', { id: item.productId.slice(0, 8) }),
      unitsSold: item.unitsSold,
      revenue: item.revenue,
    }));
  }, [topProductsQuery.data, productNames, t]);

  // 11/12/2026: phan tich tu dong chay nen - nhan xet (AI hoac quy tac) + du bao cua ml-service, tu cap nhat
  // qua WebSocket 'analytics:analysis-updated' (xem useLiveAnalysisQuery()); khong con nut "Tao tom tat"/"Chay
  // phat hien bat thuong" va bo chon chu ky rieng (backend co dinh 30 ngay gan nhat).
  const liveAnalysisQuery = useLiveAnalysisQuery();

  /** Backend chi tra ve scopeId (UUID tho, khong co ten - database-per-service). Dung LAI CHINH
   *  2 nguon du lieu cross-service da co san tren trang nay (departmentsQuery/projectNames) thay
   *  vi goi API rieng. */
  const resolveInsightScopeLabel = useCallback(
    (scope: InsightScope, scopeId: string | null): string => {
      if (scope === 'organization') return t('analytics:aiInsight.scopeOrg');
      if (scope === 'department') {
        return (departmentsQuery.data ?? []).find((d) => d.id === scopeId)?.name ?? t('analytics:aiInsight.scopeDepartment');
      }
      return projectNames[scopeId ?? ''] ?? t('analytics:aiInsight.scopeProject');
    },
    [departmentsQuery.data, projectNames, t],
  );

  // 24/09/2026: Layer 2 Diagnostic - bam vao 1 thanh trong AiInsightsChart.tsx mo panel drill-down
  // cho DUNG scope/scopeId cua thanh do (useMutation
  // cho 1 hanh dong theo yeu cau, xem hooks.ts).
  const drillDownMutation = useDrillDownMutation();
  const [drillDownTarget, setDrillDownTarget] = useState<{ scope: DrillDownScope; scopeId: string } | null>(null);

  const closeDrillDown = useCallback(() => {
    setDrillDownTarget(null);
    drillDownMutation.reset();
  }, [drillDownMutation]);

  const handleDrillDown = useCallback(
    (scope: DrillDownScope, scopeId: string) => {
      setDrillDownTarget({ scope, scopeId });
      // 11/12/2026: dung range cua ban phan tich dang hien thi (backend co dinh '30d').
      drillDownMutation.mutate({
        scope,
        scopeId,
        range: (liveAnalysisQuery.data?.range as DateRangeOption | undefined) ?? '30d',
      });
    },
    [drillDownMutation, liveAnalysisQuery.data?.range],
  );

  // 29/10/2026 - Bỏ tự chèn mockProjects và sampleDeadlines, chỉ dùng dữ liệu thực tế từ API
  const progressRows = useMemo(() => {
    return (progressQuery.data ?? []).map((item) => {
      const totalTasks = item.totalTasks ?? 0;
      const completedTasks = item.completedTasks ?? 0;
      const progress = item.progress ?? (totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0);
      return {
        projectId: item.projectId,
        name: projectNames[item.projectId] ?? t('analytics:page.unnamedProject', { id: item.projectId.slice(0, 8) }),
        progress,
        completedTasks,
        totalTasks,
      };
    });
  }, [progressQuery.data, projectNames, t]);

  // 4 Chỉ số KPI Vận hành cốt lõi & Chỉ số so sánh định lượng thực tế theo kỳ lọc
  // 29/10/2026 - Xóa bỏ các hằng số tỷ lệ phần trăm so với kỳ trước (projPct, progPct, docPct, dealPct)
  const kpiStats = useMemo(() => {
    // 1. Tổng dự án đang chạy
    const totalProjects = progressRows.length;

    // 2. Tỷ lệ tiến độ trung bình
    const avgProgress =
      totalProjects > 0
        ? Math.round(progressRows.reduce((acc, curr) => acc + curr.progress, 0) / totalProjects)
        : 0;

    // 3. Khối lượng tài liệu mới
    const docActivities = activityQuery.data ?? [];
    const totalUploads = docActivities.reduce((acc, curr) => acc + (curr.uploads || 0), 0);
    const totalShares = docActivities.reduce((acc, curr) => acc + (curr.shares || 0), 0);
    const totalDocVolume = totalUploads + totalShares;

    // 4. Doanh số / Deal hoàn tất (WON)
    const allDeals = dealsQuery.data ?? [];
    const wonDeals = allDeals.filter((d) => d.stage === 'WON');
    const totalWonValue = wonDeals.reduce((acc, curr) => acc + (Number(curr.value) || 0), 0);

    return {
      totalProjects,
      avgProgress,
      totalDocVolume,
      wonDealsCount: wonDeals.length,
      totalWonValue,
    };
  }, [progressRows, activityQuery.data, dealsQuery.data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] leading-[36px] font-semibold text-text-primary tracking-tight">{t('analytics:page.title')}</h1>
          <p className="mt-1 text-[14px] leading-[22px] text-text-secondary">{t('analytics:page.subtitle')}</p>
        </div>
        {/* Filter góc phải: DateRange w-[180px], Department w-[200px], flex-row items-center gap-2.5 */}
        <div className="flex flex-row items-center justify-end gap-2.5 shrink-0">
          <CustomFilterSelect
            value={range}
            onChange={(val) => setRange(val as DateRangeOption)}
            ariaLabel={t('analytics:filters.dateRangeAriaLabel')}
            options={DATE_RANGE_OPTIONS.map((key) => ({
              value: key,
              label: t(`common:enums.dateRange.${key}`),
            }))}
            className="w-[180px] shrink-0"
          />
          {departmentFilter.showFilter ? (
            <CustomFilterSelect
              value={departmentId}
              onChange={(val) => setDepartmentId(val)}
              ariaLabel={t('analytics:filters.departmentAriaLabel')}
              options={departmentFilter.options}
              className="w-[200px] shrink-0"
            />
          ) : (
            <span className="text-[13px] text-text-secondary">{t('analytics:filters.departmentScopeNotice')}</span>
          )}
        </div>
      </div>

      {/* HÀNG 4 THẺ CHỈ SỐ KPI NHANH (STAT CARDS - DATA FIRST, ZERO-SHADOW, ZERO-ICON) */}
      <AnalyticsKpiCards stats={kpiStats} showDeals={crmEnabled} />

      {/* KHỐI TRỢ LÝ PHÂN TÍCH NỘI BỘ (SPEC V1.1 - DATA-FIRST, ZERO-SHADOW, ZERO-ACCENT-MISMATCH) */}
      <LiveAnalysisSection
        data={liveAnalysisQuery.data}
        isLoading={liveAnalysisQuery.isLoading}
        isError={liveAnalysisQuery.isError}
        onRetry={() => liveAnalysisQuery.refetch()}
        resolveLabel={resolveInsightScopeLabel}
        onDrillDown={handleDrillDown}
      />

      {liveAnalysisQuery.data && (
        <PredictionsSection predictions={liveAnalysisQuery.data.predictions} />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="shadow-none border border-border-subtle hover:border-border-strong rounded-radius-md transition-colors">
          <CardHeader className="px-5 py-4 border-b border-border-subtle">
            <CardTitle className="text-[15px] font-semibold text-text-primary">{t('analytics:charts.projectProgressTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <ProjectProgressChart
              data={progressRows}
              isLoading={progressQuery.isLoading}
              isError={progressQuery.isError}
              onRetry={() => progressQuery.refetch()}
            />
          </CardContent>
        </Card>

        <Card className="shadow-none border border-border-subtle hover:border-border-strong rounded-radius-md transition-colors">
          <CardHeader className="px-5 py-4 border-b border-border-subtle">
            <CardTitle className="text-[15px] font-semibold text-text-primary">{t('analytics:charts.documentActivityTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <DocumentActivityChart
              data={activityQuery.data ?? []}
              isLoading={activityQuery.isLoading}
              isError={activityQuery.isError}
              onRetry={() => activityQuery.refetch()}
            />
          </CardContent>
        </Card>
      </div>

      {/* 16/10/2026: khoi "Xu huong thi truong" moi (Danh muc san pham + Kho, Technical_Spec.md
          muc 22) - mirror dung bo cuc 2 cot cua khoi ProjectProgressChart/DocumentActivityChart o
          tren, dat NGAY SAU de giu nguyen vi tri cac khoi con lai cua trang (toi thieu xao tron).
          11/12/2026: chi hien khi bat ca Kho va CRM (ECAP_MODULES) - du lieu lay tu giao dich khach hang. */}
      {salesEnabled && (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="shadow-none border border-border-subtle hover:border-border-strong rounded-radius-md transition-colors">
          <CardHeader className="px-5 py-4 border-b border-border-subtle">
            <CardTitle className="text-[15px] font-semibold text-text-primary">{t('analytics:productSales.trendTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <ProductSalesTrendChart
              data={productSalesTrendQuery.data ?? []}
              isLoading={productSalesTrendQuery.isLoading}
              isError={productSalesTrendQuery.isError}
              onRetry={() => productSalesTrendQuery.refetch()}
            />
          </CardContent>
        </Card>

        <Card className="shadow-none border border-border-subtle hover:border-border-strong rounded-radius-md transition-colors">
          <CardHeader className="px-5 py-4 border-b border-border-subtle">
            <CardTitle className="text-[15px] font-semibold text-text-primary">{t('analytics:productSales.topProductsTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <TopProductsChart
              data={topProductRows}
              isLoading={topProductsQuery.isLoading}
              isError={topProductsQuery.isError}
              onRetry={() => topProductsQuery.refetch()}
            />
          </CardContent>
        </Card>
      </div>
      )}

      <Card className="shadow-none border border-border-subtle hover:border-border-strong rounded-radius-md transition-colors">
        <CardHeader className="px-5 py-4 border-b border-border-subtle">
          <div className="flex items-center gap-1.5">
            <CardTitle className="text-[15px] font-semibold text-text-primary">{t('analytics:projectProgressTableSection.title')}</CardTitle>
            <div
              className="group relative flex items-center justify-center text-text-tertiary hover:text-text-secondary cursor-help"
              tabIndex={0}
              aria-label={t('analytics:projectProgressTable.footnote')}
            >
              <HelpCircleIcon className="h-4 w-4" />
              <div className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 z-20 hidden w-64 rounded-radius-md bg-text-primary px-3 py-1.5 text-xs text-white shadow-none group-hover:block group-focus-visible:block">
                {t('analytics:projectProgressTable.footnote')}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <QueryState
            isLoading={progressQuery.isLoading}
            isError={progressQuery.isError}
            onRetry={() => progressQuery.refetch()}
            errorTitle={t('analytics:projectProgressTableSection.errorTitle')}
            loadingFallback={
              <div className="flex justify-center py-10">
                <Spinner />
              </div>
            }
          >
            <ProjectProgressTable rows={progressRows} />
          </QueryState>
        </CardContent>
      </Card>

      {drillDownTarget && (
        <DrillDownPanel
          open
          onClose={closeDrillDown}
          title={resolveInsightScopeLabel(drillDownTarget.scope, drillDownTarget.scopeId)}
          isLoading={drillDownMutation.isPending}
          isError={drillDownMutation.isError}
          data={drillDownMutation.data}
          resolveUserName={(userId) => userNames[userId] ?? userId}
        />
      )}
    </div>
  );
}
