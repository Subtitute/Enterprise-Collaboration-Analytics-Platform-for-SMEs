import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { CustomFilterSelect } from '@/components/ui/CustomFilterSelect';
import { EmptyState } from '@/components/ui/EmptyState';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { PERMISSIONS } from '@/constants/permissions';
import { useUserNameMap } from '@/hooks/useOrgUsers';
import { apiClient, extractErrorMessage } from '@/lib/api-client';
import { formatDateTime } from '@/lib/utils';
import { usePermissions } from '@/stores/auth.store';
import { toast } from '@/stores/toast.store';
import { PageHeader } from '@/features/payroll/shared';

/**
 * 10/12/2026: thung rac + nhat ky xoa - moi service giu thung rac rieng (/trash/<ten>), trang nay gop lai. Nguoi co
 * TRASH_MANAGE thay moi muc va xoa han duoc; nguoi khac chi thay va khoi phuc muc chinh minh xoa. Het thoi han giu (30
 * ngay) thi tu xoa han; dong van con o tab "Da xoa han" lam nhat ky.
 */
const SOURCES = ['projects', 'documents', 'crm', 'inventory', 'hrm', 'iam', 'accounting'] as const;
type Source = (typeof SOURCES)[number];
type TrashStatus = 'IN_TRASH' | 'RESTORED' | 'PURGED';

interface TrashItem {
  id: string;
  entityType: string;
  entityId: string;
  title: string;
  deletedBy: string | null;
  deletedAt: string;
  purgeAfter: string;
  status: TrashStatus;
  restoredBy: string | null;
  finishedAt: string | null;
  source: Source;
}

async function fetchTrash(status: TrashStatus): Promise<TrashItem[]> {
  // Module dang tat hoac service loi thi bo qua nguon do, khong lam hong ca trang.
  const results = await Promise.allSettled(SOURCES.map((source) => apiClient.get<Omit<TrashItem, 'source'>[]>(`/trash/${source}`, { params: { status } }).then((res) => res.data.map((item) => ({ ...item, source })))));
  return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export function TrashPage() {
  const { t } = useTranslation();
  const canManage = usePermissions().includes(PERMISSIONS.TRASH_MANAGE);
  const { map: names } = useUserNameMap();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<TrashStatus>('IN_TRASH');
  const [type, setType] = useState('');
  const query = useQuery({ queryKey: ['trash', status], queryFn: () => fetchTrash(status) });
  const items = useMemo(() => (query.data ?? []).filter((item) => !type || item.entityType === type), [query.data, type]);
  const types = useMemo(() => [...new Set((query.data ?? []).map((item) => item.entityType))], [query.data]);

  const action = useMutation({
    mutationFn: ({ item, kind }: { item: TrashItem; kind: 'restore' | 'purge' }) =>
      kind === 'restore' ? apiClient.post(`/trash/${item.source}/${item.id}/restore`) : apiClient.delete(`/trash/${item.source}/${item.id}`),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['trash'] });
      // Du lieu vua khoi phuc xuat hien lai o cac trang khac.
      queryClient.invalidateQueries();
      toast.success(t(vars.kind === 'restore' ? 'trash:restored' : 'trash:purged'));
    },
    onError: (error) => toast.error(t('trash:actionFailed'), extractErrorMessage(error)),
  });

  return (
    <div className="space-y-5">
      <PageHeader title={t('trash:title')} subtitle={t(canManage ? 'trash:subtitleManage' : 'trash:subtitleOwn')} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={(['IN_TRASH', 'RESTORED', 'PURGED'] as const).map((value) => ({ value, label: t(`trash:status.${value}`) }))} value={status} onChange={(value) => setStatus(value as TrashStatus)} />
        <div className="w-56">
          <CustomFilterSelect
            value={type}
            options={[{ value: '', label: t('trash:allTypes') }, ...types.map((value) => ({ value, label: t(`trash:types.${value}`, { defaultValue: value }) }))]}
            onChange={setType}
            ariaLabel={t('trash:type')}
            position="bottom"
          />
        </div>
      </div>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {items.length === 0 ? (
          <EmptyState title={t('trash:empty')} />
        ) : (
          <div className="overflow-x-auto rounded-radius-md border border-border-subtle bg-white">
            <table className="w-full text-[13px]">
              <thead className="bg-bg-subtle text-left text-text-secondary">
                <tr>
                  <th className="px-3 py-2 font-medium">{t('trash:type')}</th>
                  <th className="px-3 py-2 font-medium">{t('trash:name')}</th>
                  <th className="px-3 py-2 font-medium">{t('trash:deletedBy')}</th>
                  <th className="px-3 py-2 font-medium">{t('trash:deletedAt')}</th>
                  <th className="px-3 py-2 font-medium">{status === 'IN_TRASH' ? t('trash:purgeAfter') : t('trash:finishedAt')}</th>
                  {status === 'IN_TRASH' && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {items.map((item) => (
                  <tr key={`${item.source}-${item.id}`}>
                    <td className="px-3 py-2 whitespace-nowrap">{t(`trash:types.${item.entityType}`, { defaultValue: item.entityType })}</td>
                    <td className="px-3 py-2">{item.title}</td>
                    <td className="px-3 py-2">{(item.deletedBy && names[item.deletedBy]) || '—'}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(item.deletedAt)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {status === 'IN_TRASH' ? formatDateTime(item.purgeAfter) : item.finishedAt ? formatDateTime(item.finishedAt) : '—'}
                      {status === 'RESTORED' && item.restoredBy && <span className="ml-1 text-text-tertiary">({names[item.restoredBy] ?? ''})</span>}
                    </td>
                    {status === 'IN_TRASH' && (
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" isLoading={action.isPending && action.variables?.item.id === item.id && action.variables.kind === 'restore'} onClick={() => action.mutate({ item, kind: 'restore' })}>
                            {t('trash:restore')}
                          </Button>
                          {canManage && (
                            <Button size="sm" variant="ghost" onClick={() => window.confirm(t('trash:confirmPurge')) && action.mutate({ item, kind: 'purge' })}>
                              {t('trash:purge')}
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
    </div>
  );
}
