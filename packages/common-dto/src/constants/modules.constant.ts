/**
 * 11/12/2026: module tuy chon bat/tat qua bien ECAP_MODULES trong infra/.env (danh sach cach nhau boi dau phay).
 * Cung bien do lam COMPOSE_PROFILES, nen module tat thi container cua no khong khoi dong; Gateway tra 503
 * GATEWAY_MODULE_DISABLED cho route cua no va GET /api/v1/modules cho web an menu, trang, nhom quyen.
 *
 * Phan loi (IAM, du an, tai lieu, nhan tin, thong bao, phan tich, ml-service) luon chay.
 * - payroll nam trong hrm-service nen chi an duoc (khong co container rieng) va can hrm.
 * - "Giao dich khach hang" cua Kho can ca inventory va crm.
 */
export const OPTIONAL_MODULES = ['crm', 'inventory', 'hrm', 'payroll', 'accounting'] as const;

export type OptionalModule = (typeof OPTIONAL_MODULES)[number];

/** Module chi chay duoc khi module khac cung bat. */
const MODULE_REQUIRES: Partial<Record<OptionalModule, OptionalModule>> = { payroll: 'hrm' };

/**
 * Doc ECAP_MODULES: bo ten la, trung lap va module thieu module phu thuoc. Chuoi rong/khong dat = tat ca
 * module tuy chon deu tat (khop COMPOSE_PROFILES rong: khong container module nao khoi dong).
 */
export function parseEnabledModules(raw: string | undefined): OptionalModule[] {
  const names = new Set((raw ?? '').split(',').map((s) => s.trim().toLowerCase()));
  return OPTIONAL_MODULES.filter((m) => names.has(m) && (!MODULE_REQUIRES[m] || names.has(MODULE_REQUIRES[m]!)));
}
