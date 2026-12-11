import { apiClient } from '@/lib/api-client';

/** 10/12/2026: API tinh luong, hop dong lao dong, nghi viec (hrm-service, Technical_Spec.md muc 33). */

export type ComponentKind = 'EARNING' | 'DEDUCTION' | 'EMPLOYER' | 'INFO';

export interface PayslipLine {
  code: string;
  name: string;
  kind: ComponentKind;
  amount: number;
  taxable: boolean;
}

export interface Payslip {
  id: string;
  runId: string;
  userId: string;
  contractId: string;
  variables: Record<string, number>;
  manualInputs: { THUONG: number; KHAU_TRU_KHAC: number };
  lines: PayslipLine[];
  gross: number;
  taxableIncome: number;
  deductions: number;
  net: number;
  employerCost: number;
  month?: string;
}

export interface PayrollTotals {
  employees: number;
  gross: number;
  deductions: number;
  net: number;
  employerCost: number;
}

export interface PayrollRun {
  id: string;
  year: number;
  month: number;
  status: 'DRAFT' | 'LOCKED';
  totals: PayrollTotals;
  missingContractUserIds: string[];
  calculatedAt?: string | null;
  lockedAt?: string | null;
}

export type PayrollRunDetail = PayrollRun & { payslips: Payslip[] };

export interface SalaryComponent {
  id: string;
  code: string;
  name: string;
  kind: ComponentKind;
  formula: string;
  taxable: boolean;
  sortOrder: number;
  active: boolean;
}

export interface PayrollParameter {
  id: string;
  code: string;
  effectiveFrom: string;
  value: number;
  description?: string | null;
}

export interface PayrollProfile {
  userId: string;
  dependents: number;
  taxCode?: string | null;
}

export interface PayrollVariables {
  variables: { code: string; label: string }[];
  parameters: string[];
  allowancePrefix: string;
  functions: string[];
}

export type ContractType = 'INDEFINITE' | 'FIXED_TERM' | 'PROBATION' | 'SHORT_TERM';
export type ContractState = 'UPCOMING' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED';

export interface Allowance {
  code: string;
  name: string;
  amount: number;
}

export interface ContractAppendix {
  id: string;
  appendixNumber: string;
  effectiveDate: string;
  baseSalary?: number | null;
  insuranceSalary?: number | null;
  allowances?: Allowance[] | null;
  endDate?: string | null;
  note?: string | null;
}

export interface LaborContract {
  id: string;
  userId: string;
  contractNumber: string;
  type: ContractType;
  startDate: string;
  endDate: string | null;
  baseSalary: number;
  insuranceSalary: number;
  allowances: Allowance[];
  documentId?: string | null;
  note?: string | null;
  status: 'ACTIVE' | 'TERMINATED';
  terminatedOn?: string | null;
  terminationReason?: string | null;
  appendices: ContractAppendix[];
  effectiveEndDate: string | null;
  state: ContractState;
  currentTerms: { baseSalary: number; insuranceSalary: number; allowances: Allowance[] };
}

export interface ContractPayload {
  userId: string;
  contractNumber: string;
  type: ContractType;
  startDate: string;
  endDate?: string | null;
  baseSalary: number;
  insuranceSalary: number;
  allowances: Allowance[];
  documentId?: string | null;
  note?: string;
}

export interface AppendixPayload {
  appendixNumber: string;
  effectiveDate: string;
  baseSalary?: number;
  insuranceSalary?: number;
  allowances?: Allowance[];
  endDate?: string;
  note?: string;
}

export type OffboardingStatus = 'PENDING' | 'REJECTED' | 'CANCELLED' | 'HANDOVER' | 'SETTLING' | 'COMPLETED';

export interface HandoverItem {
  title: string;
  assigneeId?: string | null;
  done: boolean;
  note?: string | null;
}

export interface OffboardingRequest {
  id: string;
  userId: string;
  requestedBy: string;
  reason: string;
  requestedLastDay: string;
  lastWorkingDate?: string | null;
  status: OffboardingStatus;
  decisionNote?: string | null;
  handoverItems: HandoverItem[];
  severanceAmount?: number | null;
  unusedLeaveDays?: number | null;
  unusedLeaveAmount?: number | null;
  settlementNote?: string | null;
  createdAt: string;
  notice: { days: number; workingDays: boolean; earliestLastDay: string; shortfall: boolean };
}

export interface SettlementPayload {
  severanceAmount: number;
  unusedLeaveDays: number;
  unusedLeaveAmount: number;
  note?: string;
}

const get = async <T>(url: string, params?: object) => (await apiClient.get<T>(url, { params })).data;
const post = async <T>(url: string, body?: object) => (await apiClient.post<T>(url, body ?? {})).data;
const patch = async <T>(url: string, body?: object) => (await apiClient.patch<T>(url, body ?? {})).data;
const put = async <T>(url: string, body?: object) => (await apiClient.put<T>(url, body ?? {})).data;
const del = async (url: string) => {
  await apiClient.delete(url);
};

export const payrollApi = {
  myPayslips: () => get<Payslip[]>('/payroll/payslips/me'),
  runs: () => get<PayrollRun[]>('/payroll/runs'),
  run: (id: string) => get<PayrollRunDetail>(`/payroll/runs/${id}`),
  createRun: (month: string) => post<PayrollRun>('/payroll/runs', { month }),
  recalculate: (id: string) => post<PayrollRun>(`/payroll/runs/${id}/recalculate`),
  lockRun: (id: string) => post<PayrollRun>(`/payroll/runs/${id}/lock`),
  deleteRun: (id: string) => del(`/payroll/runs/${id}`),
  updateInputs: (runId: string, payslipId: string, bonus: number, otherDeduction: number) =>
    patch<Payslip>(`/payroll/runs/${runId}/payslips/${payslipId}`, { bonus, otherDeduction }),
  variables: () => get<PayrollVariables>('/payroll/variables'),
  components: () => get<SalaryComponent[]>('/payroll/components'),
  createComponent: (body: Omit<SalaryComponent, 'id'>) => post<SalaryComponent>('/payroll/components', body),
  updateComponent: (id: string, body: Partial<Omit<SalaryComponent, 'id' | 'code'>>) => patch<SalaryComponent>(`/payroll/components/${id}`, body),
  deleteComponent: (id: string) => del(`/payroll/components/${id}`),
  parameters: () => get<{ rows: PayrollParameter[]; current: Record<string, number> }>('/payroll/parameters'),
  createParameter: (body: Omit<PayrollParameter, 'id'>) => post<PayrollParameter>('/payroll/parameters', body),
  updateParameter: (id: string, body: { value?: number; description?: string }) => patch<PayrollParameter>(`/payroll/parameters/${id}`, body),
  deleteParameter: (id: string) => del(`/payroll/parameters/${id}`),
  profiles: () => get<PayrollProfile[]>('/payroll/profiles'),
  upsertProfile: (userId: string, dependents: number, taxCode: string | null) => put<PayrollProfile>(`/payroll/profiles/${userId}`, { dependents, taxCode }),
};

export const contractsApi = {
  mine: () => get<LaborContract[]>('/contracts/me'),
  list: (params: { state?: string; expiringWithinDays?: number } = {}) => get<LaborContract[]>('/contracts', params),
  create: (body: ContractPayload) => post<LaborContract>('/contracts', body),
  addAppendix: (id: string, body: AppendixPayload) => post<LaborContract>(`/contracts/${id}/appendices`, body),
  terminate: (id: string, terminatedOn: string, reason: string) => post<LaborContract>(`/contracts/${id}/terminate`, { terminatedOn, reason }),
};

export const offboardingApi = {
  mine: () => get<OffboardingRequest[]>('/offboarding/me'),
  list: () => get<OffboardingRequest[]>('/offboarding'),
  create: (body: { requestedLastDay: string; reason: string; userId?: string }) => post<OffboardingRequest>('/offboarding', body),
  cancel: (id: string) => patch<OffboardingRequest>(`/offboarding/${id}/cancel`),
  approve: (id: string, body: { lastWorkingDate?: string; note?: string }) => patch<OffboardingRequest>(`/offboarding/${id}/approve`, body),
  reject: (id: string, note: string) => patch<OffboardingRequest>(`/offboarding/${id}/reject`, { note }),
  updateHandover: (id: string, items: HandoverItem[]) => put<OffboardingRequest>(`/offboarding/${id}/handover`, { items }),
  completeHandover: (id: string) => post<OffboardingRequest>(`/offboarding/${id}/handover/complete`),
  updateSettlement: (id: string, body: SettlementPayload) => patch<OffboardingRequest>(`/offboarding/${id}/settlement`, body),
  complete: (id: string) => post<OffboardingRequest>(`/offboarding/${id}/complete`),
};
