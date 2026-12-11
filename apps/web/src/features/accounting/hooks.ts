import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { extractErrorMessage } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { accountingApi, type PartnerKind } from './api';

/** 10/12/2026: react-query cho ke toan - moi thao tac ghi lam moi toan bo cache 'accounting' (so lieu lien quan nhau). */

export const ACCOUNTING_KEY = ['accounting'] as const;

export function useAccountingAction<TArgs>(fn: (args: TArgs) => Promise<unknown>, successKey: string) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ACCOUNTING_KEY });
      toast.success(t(successKey));
    },
    onError: (error) => toast.error(t('accounting:common.actionFailed'), extractErrorMessage(error)),
  });
}

const key = (...parts: unknown[]) => [...ACCOUNTING_KEY, ...parts];

export const useAccounts = () => useQuery({ queryKey: key('accounts'), queryFn: accountingApi.accounts });
export const usePartners = (kind?: PartnerKind) => useQuery({ queryKey: key('partners', kind), queryFn: () => accountingApi.partners(kind ? { kind } : undefined) });
export const useAccountingSettings = () => useQuery({ queryKey: key('settings'), queryFn: accountingApi.settings });
export const useVouchers = (params: object) => useQuery({ queryKey: key('vouchers', params), queryFn: () => accountingApi.vouchers(params) });
export const useVoucher = (id: string | null) => useQuery({ queryKey: key('voucher', id), queryFn: () => accountingApi.voucher(id as string), enabled: !!id });
export const useInvoices = (params: object) => useQuery({ queryKey: key('invoices', params), queryFn: () => accountingApi.invoices(params) });
export const useAging = (asOf: string) => useQuery({ queryKey: key('aging', asOf), queryFn: () => accountingApi.aging(asOf) });
export const usePeriods = () => useQuery({ queryKey: key('periods'), queryFn: accountingApi.periods });
export const useOpening = () => useQuery({ queryKey: key('opening'), queryFn: accountingApi.opening });
export const useBankAccounts = () => useQuery({ queryKey: key('bank-accounts'), queryFn: accountingApi.bankAccounts });
export const useStatementLines = (bankAccountId: string, status?: string) =>
  useQuery({ queryKey: key('statement', bankAccountId, status), queryFn: () => accountingApi.statementLines({ bankAccountId, status }), enabled: !!bankAccountId });
export const useBankSummary = (bankAccountId: string, from: string, to: string) =>
  useQuery({ queryKey: key('bank-summary', bankAccountId, from, to), queryFn: () => accountingApi.bankSummary({ bankAccountId, from, to }), enabled: !!bankAccountId });
