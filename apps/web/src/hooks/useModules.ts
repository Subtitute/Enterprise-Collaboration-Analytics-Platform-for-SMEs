import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { useIsAuthenticated } from '@/stores/auth.store';

/**
 * 11/12/2026: module tuy chon bat/tat qua ECAP_MODULES trong infra/.env (dong bo voi
 * packages/common-dto/src/constants/modules.constant.ts - khai bao lai dang ESM nhu constants/permissions.ts).
 * Module tat: container khong chay, Gateway tra 503 GATEWAY_MODULE_DISABLED, web an menu/trang/nhom quyen.
 */
export const OPTIONAL_MODULES = ['crm', 'inventory', 'hrm', 'payroll', 'accounting'] as const;
export type OptionalModule = (typeof OPTIONAL_MODULES)[number];

async function fetchEnabledModules(): Promise<OptionalModule[]> {
  const { data } = await apiClient.get<{ enabled: OptionalModule[] }>('/modules');
  return data.enabled;
}

/** Cau hinh chi doi khi khoi dong lai Gateway nen tai 1 lan cho ca phien. */
export function useModulesQuery() {
  const isAuthenticated = useIsAuthenticated();
  return useQuery({
    queryKey: ['modules'],
    queryFn: fetchEnabledModules,
    staleTime: Infinity,
    enabled: isAuthenticated,
  });
}

/** Danh sach module dang bat; undefined khi chua tai xong (hoac loi). */
export function useEnabledModules(): OptionalModule[] | undefined {
  return useModulesQuery().data;
}

/** Module (hoac tat ca module trong mang) dang bat. Khi chua tai xong coi nhu bat de menu khong nhay. */
export function isModuleEnabled(enabled: OptionalModule[] | undefined, module: OptionalModule | OptionalModule[]): boolean {
  if (!enabled) return true;
  return (Array.isArray(module) ? module : [module]).every((m) => enabled.includes(m));
}

export function useModuleEnabled(module: OptionalModule | OptionalModule[]): boolean {
  return isModuleEnabled(useEnabledModules(), module);
}
