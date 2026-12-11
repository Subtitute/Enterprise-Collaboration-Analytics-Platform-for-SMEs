import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/stores/toast.store';
import { extractErrorMessage } from '@/lib/api-client';
import type { Deal, SalesPipeline } from '@/types';
import {
  createCustomer,
  createDeal,
  deleteCustomer,
  deleteDeal,
  fetchCustomer,
  fetchCustomers,
  fetchDeals,
  updateCustomer,
  updateDeal,
  updateDealStage,
  pipelinesApi,
} from './api';
import type { CreateCustomerPayload, CreateDealPayload, FetchCustomersParams, UpdateCustomerPayload } from './api';

export function useCustomersQuery(params: FetchCustomersParams = {}) {
  return useQuery({ queryKey: ['customers', params], queryFn: () => fetchCustomers(params) });
}

export function useCustomerQuery(id: string | undefined) {
  return useQuery({ queryKey: ['customer', id], queryFn: () => fetchCustomer(id as string), enabled: Boolean(id) });
}

export function useCreateCustomer() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCustomerPayload) => createCustomer(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success(t('crm:hooks.customer.createSuccess'));
    },
    onError: (error) => toast.error(t('crm:hooks.customer.createError'), extractErrorMessage(error)),
  });
}

export function useUpdateCustomer(id: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    // 17/09/2026: UpdateCustomerPayload (thay Partial<CreateCustomerPayload>) - cho phep them
    // ownerUserId khi doi nguoi phu trach (CustomerDetailPage.tsx), xem chu thich tai api.ts.
    mutationFn: (payload: UpdateCustomerPayload) => updateCustomer(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['customer', id] });
      toast.success(t('crm:hooks.customer.updateSuccess'));
    },
    onError: (error) => toast.error(t('crm:hooks.customer.updateError'), extractErrorMessage(error)),
  });
}

export function useDeleteCustomer() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCustomer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success(t('crm:hooks.customer.deleteSuccess'));
    },
    onError: (error) => toast.error(t('crm:hooks.customer.deleteError'), extractErrorMessage(error)),
  });
}

export function useDealsQuery(customerId: string | undefined) {
  return useQuery({
    queryKey: ['deals', customerId],
    queryFn: () => fetchDeals({ customerId }),
    enabled: Boolean(customerId),
  });
}

// 11/12/2026: them options.enabled - trang Phan tich tat query khi module CRM tat (ECAP_MODULES).
export function useAllDealsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['deals', 'all'],
    queryFn: () => fetchDeals({}),
    staleTime: 60_000,
    enabled: options?.enabled,
  });
}

export function useCreateDeal(customerId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Omit<CreateDealPayload, 'customerId'>) => createDeal({ customerId, ...payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deals', customerId] });
      queryClient.invalidateQueries({ queryKey: ['customer', customerId] });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success(t('crm:hooks.deal.createSuccess'));
    },
    onError: (error) => toast.error(t('crm:hooks.deal.createError'), extractErrorMessage(error)),
  });
}

export function useUpdateDeal(customerId: string, dealId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<Omit<CreateDealPayload, 'customerId'>>) => updateDeal(dealId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deals', customerId] });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success(t('crm:hooks.deal.updateSuccess'));
    },
    onError: (error) => toast.error(t('crm:hooks.deal.updateError'), extractErrorMessage(error)),
  });
}

export function useDeleteDeal(customerId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dealId: string) => deleteDeal(dealId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deals', customerId] });
      queryClient.invalidateQueries({ queryKey: ['customer', customerId] });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success(t('crm:hooks.deal.deleteSuccess'));
    },
    onError: (error) => toast.error(t('crm:hooks.deal.deleteError'), extractErrorMessage(error)),
  });
}

/** Cap nhat giai doan Kanban (keo-tha) - optimistic update, mirror useUpdateTaskStatus. */
// 10/12/2026: chuyen theo stageId cua quy trinh; cap nhat lac quan ca giai doan hien thi.
export function useUpdateDealStage(customerId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const queryKey = ['deals', customerId];

  return useMutation({
    mutationFn: ({ dealId, stageId }: { dealId: string; stageId: string }) => updateDealStage(dealId, stageId),
    onMutate: async ({ dealId, stageId }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Deal[]>(queryKey);
      const stage = (queryClient.getQueryData<SalesPipeline[]>(['pipelines']) ?? []).flatMap((p) => p.stages).find((item) => item.id === stageId) ?? null;
      queryClient.setQueryData<Deal[]>(queryKey, (old) => (old ?? []).map((d) => (d.id === dealId ? { ...d, stageId, pipelineStage: stage } : d)));
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error(t('crm:hooks.deal.updateStageError'), extractErrorMessage(error));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['pipelines'] });
      queryClient.invalidateQueries({ queryKey: ['deal-forecast'] });
    },
  });
}

// 10/12/2026: quy trinh ban hang tu cau hinh.
export function usePipelinesQuery() {
  return useQuery({ queryKey: ['pipelines'], queryFn: pipelinesApi.list, staleTime: 60_000 });
}

export function useDealForecastQuery(pipelineId?: string) {
  return useQuery({ queryKey: ['deal-forecast', pipelineId ?? 'all'], queryFn: () => pipelinesApi.forecast(pipelineId) });
}

/** Thao tac cau hinh quy trinh: lam moi quy trinh, deal va du bao; loi hien toast. */
export function usePipelineAction<TArgs>(fn: (args: TArgs) => Promise<unknown>, successKey: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pipelines'] });
      queryClient.invalidateQueries({ queryKey: ['deals'] });
      queryClient.invalidateQueries({ queryKey: ['deal-forecast'] });
      toast.success(t(successKey));
    },
    onError: (error) => toast.error(t('crm:pipelines.actionFailed'), extractErrorMessage(error)),
  });
}
