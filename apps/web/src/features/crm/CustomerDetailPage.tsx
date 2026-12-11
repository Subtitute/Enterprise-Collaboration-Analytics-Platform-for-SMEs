import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { FullPageSpinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { QueryState } from '@/components/ui/QueryState';
import { Dropdown } from '@/components/ui/Dropdown';
import { Avatar } from '@/components/ui/Avatar';
import { ChevronLeftIcon, MailIcon, PlusIcon, BuildingIcon, UserIcon, CheckIcon } from '@/components/ui/Icons';
import { usePermissions } from '@/stores/auth.store';
import { useUserNameMap } from '@/hooks/useOrgUsers';
import { formatDealValue } from './utils';
import { useCustomerQuery, useDealsQuery, usePipelinesQuery, useUpdateCustomer } from './hooks';
import { Tabs } from '@/components/ui/Tabs';
import { DealKanbanBoard } from './components/DealKanbanBoard';
import { CustomerTypeBadge } from './components/CustomerCard';
import { NewDealModal } from './components/NewDealModal';
import { DealDetailModal } from './components/DealDetailModal';
// 16/10/2026: khoi "San pham da mua" moi (gan giao dich khach hang, Danh muc san pham + Kho,
// Technical_Spec.md muc 22) - panel rieng dat NGAY DUOI Kanban deal, khong chen tab moi (trang nay
// chua tung dung Tabs.tsx, giu dung bo cuc hien co, xem chu thich day du tai CustomerPurchaseHistory.tsx).
import { CustomerPurchaseHistory } from './components/CustomerPurchaseHistory';
import type { Deal, SalesPipeline } from '@/types';
import { PERMISSIONS } from '@/constants/permissions';
import { useModuleEnabled } from '@/hooks/useModules';

/** Chi tiet khach hang + Kanban pipeline ban hang (Wireframe.md muc 12) - mirror ProjectDetailPage.tsx. */
export function CustomerDetailPage() {
  const { t } = useTranslation();
  const inventoryEnabled = useModuleEnabled('inventory');
  const { customerId = '' } = useParams<{ customerId: string }>();
  const customerQuery = useCustomerQuery(customerId);
  const dealsQuery = useDealsQuery(customerId);
  // 10/12/2026: nhieu quy trinh ban hang - tab gom quy trinh dang bat va quy trinh dang chua deal cua khach.
  const pipelinesQuery = usePipelinesQuery();
  const [pipelineTab, setPipelineTab] = useState('');

  const [isNewDealOpen, setIsNewDealOpen] = useState(false);
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);

  const handleOpenNewDeal = useCallback(() => setIsNewDealOpen(true), []);
  const handleCloseNewDeal = useCallback(() => setIsNewDealOpen(false), []);
  const handleCloseDealDetail = useCallback(() => setSelectedDeal(null), []);

  const { map: userNameMap, users: orgUsers } = useUserNameMap();
  const updateCustomerOwner = useUpdateCustomer(customerId);
  const permissions = usePermissions();

  // 17/09/2026: Doi nguoi phu trach khach hang (Customer.ownerUserId, PATCH /customers/:id) - BE
  // da xac thuc PERMISSIONS.CUSTOMER_UPDATE truoc khi cho goi endpoint nay. Dung usePermissions()
  // (stores/auth.store.ts, giai ma truong permissions[] co san trong JWT access token) thay vi
  // doan ten vai tro - day chinh la ly do ham nay ra doi (xem chu thich canAccessAdminArea,
  // lib/utils.ts), tranh sai neu 1 to chuc tuy chinh lai quyen cua vai tro qua trang Roles &
  // Permissions (luc do doan theo TEN vai tro se sai). Chi an/hien nut - BE van la noi thuc thi
  // that su, PATCH van tra 403 neu tai khoan khong thuc su co quyen.
  const canReassignOwner = permissions.includes(PERMISSIONS.CUSTOMER_UPDATE);

  if (customerQuery.isLoading) return <FullPageSpinner label={t('crm:customerDetailPage.loading')} />;
  if (customerQuery.isError || !customerQuery.data) {
    return (
      <EmptyState
        title={t('crm:customerDetailPage.notFoundTitle')}
        description={t('crm:customerDetailPage.notFoundDescription')}
      />
    );
  }

  const customer = customerQuery.data;
  const deals = dealsQuery.data ?? [];
  const ownerName = userNameMap[customer.ownerUserId] ?? '—';

  return (
    <div className="space-y-5">
      <Link to="/customers" className="inline-flex items-center gap-1.5 text-[13px] text-text-secondary hover:text-text-primary transition-colors">
        <ChevronLeftIcon className="h-3.5 w-3.5 stroke-1.5" /> {t('crm:customerDetailPage.backToList')}
      </Link>

      <div className="flex flex-col justify-between gap-4 rounded-radius-lg border border-border-subtle bg-white p-5 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h1 className="text-[22px] leading-[30px] font-semibold text-text-primary">{customer.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {customer.company && (
              <span className="flex items-center gap-1.5 text-[13px] text-text-secondary">
                <BuildingIcon className="h-3.5 w-3.5 text-text-tertiary stroke-1.5" /> {customer.company}
              </span>
            )}
            {customer.email && (
              <span className="flex items-center gap-1.5 text-[13px] text-text-secondary font-mono text-[12px]">
                <MailIcon className="h-3.5 w-3.5 text-text-tertiary stroke-1.5" /> {customer.email}
              </span>
            )}
            <span className="flex items-center gap-1.5 text-[13px] text-text-secondary">
              <UserIcon className="h-3.5 w-3.5 text-text-tertiary stroke-1.5" />
              <span>{t('crm:customerDetailPage.ownerLabel')}: <strong className="font-medium text-text-primary">{ownerName}</strong></span>
              {canReassignOwner && (
                <>
                  <span>·</span>
                  <Dropdown
                    align="left"
                    panelClassName="min-w-[240px] p-1 rounded-radius-md border border-border-subtle bg-white shadow-md space-y-0.5"
                    trigger={({ toggle }) => (
                      <button
                        type="button"
                        onClick={toggle}
                        title={t('crm:customerDetailPage.changeOwnerAriaLabel')}
                        className="cursor-pointer font-medium text-accent hover:underline text-[13px]"
                      >
                        {t('crm:customerDetailPage.changeOwner')}
                      </button>
                    )}
                  >
                    {({ close }) => (
                      <div className="max-h-60 overflow-y-auto space-y-0.5">
                        <div className="border-b border-border-subtle px-2.5 py-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">
                            {t('crm:customerDetailPage.reassignOwnerHeading')}
                          </p>
                        </div>
                        {orgUsers.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              if (u.id !== customer.ownerUserId) updateCustomerOwner.mutate({ ownerUserId: u.id });
                              close();
                            }}
                            className="group flex w-full items-center gap-2.5 rounded-radius-sm px-2.5 py-1.5 text-left text-[12px] transition-colors hover:bg-bg-subtle cursor-pointer"
                          >
                            <Avatar name={u.fullName} size="sm" className="h-6 w-6 text-[10px]" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-text-primary">
                                {u.fullName}
                              </p>
                              <p className="truncate font-mono text-[10px] text-text-tertiary tabular-nums">{u.email}</p>
                            </div>
                            {u.id === customer.ownerUserId && <CheckIcon className="h-3.5 w-3.5 shrink-0 text-[#2F6F44]" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </Dropdown>
                </>
              )}
            </span>
          </div>

          <div className="mt-2 text-[13px] text-text-secondary flex items-center gap-3">
            <span>
              {t('crm:customerDetailPage.openDealsSummary', {
                count: customer.openDealCount ?? 0,
                value: formatDealValue(customer.openDealValue ?? 0),
              })}
            </span>
            {customer.notes && <CustomerTypeBadge notes={customer.notes} />}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleOpenNewDeal}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-radius-sm bg-text-primary hover:bg-black text-white text-[13px] font-medium transition-colors cursor-pointer"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>{t('crm:customerDetailPage.newDeal')}</span>
          </button>
        </div>
      </div>

      <QueryState
        isLoading={dealsQuery.isLoading}
        isError={dealsQuery.isError}
        onRetry={() => dealsQuery.refetch()}
        loadingFallback={<FullPageSpinner label={t('crm:customerDetailPage.dealsLoading')} />}
        errorTitle={t('crm:customerDetailPage.dealsErrorTitle')}
        errorDescription={t('crm:customerDetailPage.dealsErrorDescription')}
      >
        {deals.length === 0 ? (
          <EmptyState
            title={t('crm:customerDetailPage.emptyDealsTitle')}
            description={t('crm:customerDetailPage.emptyDealsDescription')}
            action={
              <button
                type="button"
                onClick={handleOpenNewDeal}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-radius-sm bg-text-primary hover:bg-black text-white text-[13px] font-medium transition-colors cursor-pointer"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>{t('crm:customerDetailPage.createFirstDeal')}</span>
              </button>
            }
          />
        ) : (
          <PipelineBoard customerId={customerId} deals={deals} pipelines={pipelinesQuery.data ?? []} value={pipelineTab} onChange={setPipelineTab} onDealClick={setSelectedDeal} />
        )}
      </QueryState>

      <NewDealModal customerId={customerId} open={isNewDealOpen} onClose={handleCloseNewDeal} />
      <DealDetailModal customerId={customerId} deal={selectedDeal} onClose={handleCloseDealDetail} />

      {/* 11/12/2026: giao dich theo khach hang thuoc Kho - an khi module Kho tat (ECAP_MODULES). */}
      {inventoryEnabled && <CustomerPurchaseHistory customerId={customerId} />}
    </div>
  );
}

/** 10/12/2026: chon quy trinh (tab) roi hien Kanban theo giai doan cua quy trinh do. */
function PipelineBoard({ customerId, deals, pipelines, value, onChange, onDealClick }: {
  customerId: string;
  deals: Deal[];
  pipelines: SalesPipeline[];
  value: string;
  onChange: (id: string) => void;
  onDealClick: (deal: Deal) => void;
}) {
  const visible = pipelines.filter((pipeline) => pipeline.isActive || deals.some((deal) => deal.pipelineId === pipeline.id));
  const fallback = visible.find((pipeline) => deals.some((deal) => deal.pipelineId === pipeline.id)) ?? visible.find((pipeline) => pipeline.isDefault) ?? visible[0];
  const current = visible.find((pipeline) => pipeline.id === value) ?? fallback;
  if (!current) return null;
  return (
    <div className="space-y-3">
      {visible.length > 1 && (
        <Tabs
          tabs={visible.map((pipeline) => ({ value: pipeline.id, label: `${pipeline.name} (${deals.filter((deal) => deal.pipelineId === pipeline.id).length})` }))}
          value={current.id}
          onChange={onChange}
        />
      )}
      <DealKanbanBoard customerId={customerId} pipeline={current} deals={deals.filter((deal) => deal.pipelineId === current.id)} onDealClick={onDealClick} />
    </div>
  );
}
