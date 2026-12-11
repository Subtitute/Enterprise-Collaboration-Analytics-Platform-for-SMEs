import { ContractAllowance, LaborContractType } from '../entities/labor-contract.entity';
import { addDays, daysInclusive } from '../work-calendar/work-calendar.util';
import { ContractTerms } from '../payroll/payroll-catalog';

/**
 * 10/12/2026: quy tac hop dong lao dong (phan thuan, khong cham DB) - thoi han theo loai hop dong,
 * dieu khoan hieu luc tai 1 ngay sau cac phu luc, thoi han bao truoc va goi y tro cap thoi viec.
 */

export interface ContractLike {
  type: LaborContractType;
  startDate: string;
  endDate: string | null;
  baseSalary: number;
  insuranceSalary: number;
  allowances: ContractAllowance[];
  status: 'ACTIVE' | 'TERMINATED';
  terminatedOn?: string | null;
}

export interface AppendixLike {
  effectiveDate: string;
  createdAt?: Date;
  baseSalary?: number | null;
  insuranceSalary?: number | null;
  allowances?: ContractAllowance[] | null;
  endDate?: string | null;
}

export type ContractState = 'UPCOMING' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED';

/** Cong `months` thang vao ngay 'YYYY-MM-DD'; ngay 31 sang thang ngan hon thi lui ve cuoi thang. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

/** Ngay cuoi cua thoi han `months` thang tinh tu `start` (01/01 + 12 thang -> 31/12). */
export function termEnd(start: string, months: number): string {
  return addDays(addMonths(start, months), -1);
}

/** Thoi han hop le theo loai (Dieu 20, 25 BLLD 2019); tra ve thong bao loi hoac null. */
export function findContractTermError(type: LaborContractType, startDate: string, endDate: string | null): string | null {
  if (type === LaborContractType.INDEFINITE) return endDate ? 'Hợp đồng không xác định thời hạn không có ngày kết thúc' : null;
  if (!endDate) return 'Loại hợp đồng này phải có ngày kết thúc';
  if (endDate < startDate) return 'Ngày kết thúc phải sau ngày bắt đầu';
  if (type === LaborContractType.FIXED_TERM && endDate > termEnd(startDate, 36)) return 'Hợp đồng xác định thời hạn tối đa 36 tháng';
  if (type === LaborContractType.SHORT_TERM && endDate >= termEnd(startDate, 3)) return 'Hợp đồng dưới 3 tháng phải ngắn hơn 3 tháng kể từ ngày bắt đầu';
  if (type === LaborContractType.PROBATION && daysInclusive(startDate, endDate) > 180) return 'Thời gian thử việc tối đa 180 ngày';
  return null;
}

function byEffectiveDate(a: AppendixLike, b: AppendixLike): number {
  if (a.effectiveDate !== b.effectiveDate) return a.effectiveDate < b.effectiveDate ? -1 : 1;
  return (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
}

/** Ngay ket thuc hien tai: phu luc gia han moi nhat (ke ca ky truoc ngay hieu luc), roi den hop dong goc. */
export function effectiveEndDate(contract: ContractLike, appendices: AppendixLike[]): string | null {
  const extensions = appendices.filter((appendix) => appendix.endDate).sort(byEffectiveDate);
  const end = extensions.length ? (extensions[extensions.length - 1].endDate as string) : contract.endDate;
  if (contract.status === 'TERMINATED' && contract.terminatedOn) return end && end < contract.terminatedOn ? end : contract.terminatedOn;
  return end;
}

/** Luong/phu cap ap dung tai ngay `date` = hop dong goc + cac phu luc co hieu luc den ngay do. */
export function resolveContractTerms(contract: ContractLike, appendices: AppendixLike[], date: string): ContractTerms {
  const terms: ContractTerms = { baseSalary: contract.baseSalary, insuranceSalary: contract.insuranceSalary, allowances: contract.allowances ?? [] };
  for (const appendix of [...appendices].sort(byEffectiveDate)) {
    if (appendix.effectiveDate > date) break;
    if (appendix.baseSalary != null) terms.baseSalary = appendix.baseSalary;
    if (appendix.insuranceSalary != null) terms.insuranceSalary = appendix.insuranceSalary;
    if (appendix.allowances) terms.allowances = appendix.allowances;
  }
  return terms;
}

export function contractCovers(contract: ContractLike, appendices: AppendixLike[], from: string, to: string): boolean {
  const end = effectiveEndDate(contract, appendices);
  return contract.startDate <= to && (!end || end >= from);
}

export function contractState(contract: ContractLike, appendices: AppendixLike[], today: string): ContractState {
  if (contract.status === 'TERMINATED' && contract.terminatedOn && contract.terminatedOn < today) return 'TERMINATED';
  if (contract.startDate > today) return 'UPCOMING';
  const end = effectiveEndDate(contract, appendices);
  return end && end < today ? 'EXPIRED' : 'ACTIVE';
}

export interface NoticeRule {
  days: number;
  workingDays: boolean;
}

/** Thoi han bao truoc khi nguoi lao dong don phuong nghi viec (Dieu 35 BLLD 2019). */
export function noticeRule(contract: Pick<ContractLike, 'type' | 'startDate' | 'endDate'> | null): NoticeRule {
  if (!contract) return { days: 0, workingDays: false };
  switch (contract.type) {
    case LaborContractType.INDEFINITE:
      return { days: 45, workingDays: false };
    case LaborContractType.FIXED_TERM:
      return contract.endDate && contract.endDate >= termEnd(contract.startDate, 12) ? { days: 30, workingDays: false } : { days: 3, workingDays: true };
    case LaborContractType.SHORT_TERM:
      return { days: 3, workingDays: true };
    default:
      return { days: 0, workingDays: false };
  }
}

/** Ngay som nhat duoc nghi neu bao truoc dung han - quy doi ngay lam viec thanh ngay lich (xap xi). */
export function earliestLastDay(submittedOn: string, rule: NoticeRule): string {
  return addDays(submittedOn, rule.workingDays ? Math.ceil(rule.days * 7 / 5) : rule.days);
}

export interface SeveranceSuggestion {
  totalMonths: number;
  uninsuredMonths: number;
  years: number;
  amount: number;
}

/**
 * Goi y tro cap thoi viec (Dieu 46 BLLD 2019, Dieu 8 ND 145/2020): lam viec thuong xuyen tu du 12 thang;
 * moi nam = 1/2 thang luong; chi tinh thoi gian KHONG dong BHTN (thu viec, hop dong luong dong BH = 0).
 * Thang le <= 6 tinh 1/2 nam, > 6 tinh 1 nam. Ke toan dieu chinh lai neu can.
 */
export function suggestSeverance(contracts: ContractLike[], lastWorkingDate: string, monthlySalary: number): SeveranceSuggestion {
  let totalMonths = 0;
  let uninsuredMonths = 0;
  for (const contract of contracts) {
    if (contract.startDate > lastWorkingDate) continue;
    const end = [contract.endDate, contract.terminatedOn, lastWorkingDate].filter((d): d is string => !!d).sort()[0];
    const months = daysInclusive(contract.startDate, end) / 30.4375;
    totalMonths += months;
    if (contract.type === LaborContractType.PROBATION || contract.insuranceSalary <= 0) uninsuredMonths += months;
  }
  const whole = Math.floor(uninsuredMonths / 12);
  const rest = uninsuredMonths - whole * 12;
  const years = totalMonths >= 12 ? whole + (rest < 0.5 ? 0 : rest <= 6 ? 0.5 : 1) : 0;
  return {
    totalMonths: Math.round(totalMonths * 10) / 10,
    uninsuredMonths: Math.round(uninsuredMonths * 10) / 10,
    years,
    amount: Math.round(0.5 * monthlySalary * years),
  };
}
