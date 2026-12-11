import { Link, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/ui/EmptyState';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { isModuleEnabled, useModulesQuery, type OptionalModule } from '@/hooks/useModules';

/**
 * 11/12/2026: route long cua module tuy chon - module tat (ECAP_MODULES) thi bao "chua bat" thay vi mo trang
 * roi nhan loi 503 tu Gateway (nguoi dung go thang URL hoac bam link cu trong thong bao). Cho danh sach module tai
 * xong moi mo trang (tranh goi API cua module tat); loi tai danh sach thi mo trang binh thuong.
 */
export function ModuleGate({ module }: { module: OptionalModule | OptionalModule[] }) {
  const { t } = useTranslation();
  const query = useModulesQuery();
  if (query.isPending) return <FullPageSpinner label={t('common:loadingPage')} />;
  if (isModuleEnabled(query.data, module)) return <Outlet />;
  return (
    <EmptyState
      title={t('common:modules.disabledTitle')}
      description={t('common:modules.disabledDescription')}
      action={
        <Link to="/dashboard" className="text-sm font-medium text-accent hover:underline">
          {t('common:modules.backToDashboard')}
        </Link>
      }
    />
  );
}
