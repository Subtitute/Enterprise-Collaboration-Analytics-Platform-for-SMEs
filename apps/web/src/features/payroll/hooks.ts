import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { extractErrorMessage } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { contractsApi, offboardingApi, payrollApi } from './api';

/** 10/12/2026: react-query cho tinh luong, hop dong, nghi viec - moi thao tac ghi dung 1 helper useAction. */

export const KEYS = {
  payroll: ['payroll'] as const,
  contracts: ['contracts'] as const,
  offboarding: ['offboarding'] as const,
};

export function useAction<TArgs>(fn: (args: TArgs) => Promise<unknown>, invalidate: readonly (readonly string[])[], successKey: string) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      invalidate.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
      toast.success(t(successKey));
    },
    onError: (error) => toast.error(t('payroll:common.actionFailed'), extractErrorMessage(error)),
  });
}

export const useMyPayslips = () => useQuery({ queryKey: [...KEYS.payroll, 'mine'], queryFn: payrollApi.myPayslips });
export const usePayrollRuns = (enabled = true) => useQuery({ queryKey: [...KEYS.payroll, 'runs'], queryFn: payrollApi.runs, enabled });
export const usePayrollRun = (id: string | null) =>
  useQuery({ queryKey: [...KEYS.payroll, 'run', id], queryFn: () => payrollApi.run(id as string), enabled: !!id });
export const usePayrollVariables = () => useQuery({ queryKey: [...KEYS.payroll, 'variables'], queryFn: payrollApi.variables });
export const useSalaryComponents = () => useQuery({ queryKey: [...KEYS.payroll, 'components'], queryFn: payrollApi.components });
export const usePayrollParameters = () => useQuery({ queryKey: [...KEYS.payroll, 'parameters'], queryFn: payrollApi.parameters });
export const usePayrollProfiles = () => useQuery({ queryKey: [...KEYS.payroll, 'profiles'], queryFn: payrollApi.profiles });

export const useMyContracts = () => useQuery({ queryKey: [...KEYS.contracts, 'mine'], queryFn: contractsApi.mine });
export const useContracts = (params: { state?: string; expiringWithinDays?: number }, enabled = true) =>
  useQuery({ queryKey: [...KEYS.contracts, 'list', params], queryFn: () => contractsApi.list(params), enabled });

export const useMyOffboarding = () => useQuery({ queryKey: [...KEYS.offboarding, 'mine'], queryFn: offboardingApi.mine });
export const useOffboardingList = (enabled = true) => useQuery({ queryKey: [...KEYS.offboarding, 'list'], queryFn: offboardingApi.list, enabled });
