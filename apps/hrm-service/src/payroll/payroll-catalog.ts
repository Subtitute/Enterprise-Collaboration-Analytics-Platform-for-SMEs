import { SalaryComponentKind } from '../entities/salary-component.entity';
import { ContractAllowance, LaborContractType } from '../entities/labor-contract.entity';
import { PayslipManualInputs } from '../entities/payslip.entity';
import { TimesheetDay, TimesheetRow } from '../timesheets/timesheet-calculator';
import { AGGREGATE_GROSS, AGGREGATE_TAXABLE, ComponentDef } from './payroll-engine';

/**
 * 10/12/2026: danh muc bien, tham so phap ly mac dinh va thanh phan luong mac dinh. Tham so va thanh
 * phan duoc chep vao to chuc o lan dau mo bang luong; sau do ke toan sua/them tren giao dien.
 */

export interface VariableInfo {
  code: string;
  label: string;
}

export const PAYROLL_VARIABLES: VariableInfo[] = [
  { code: 'LUONG_CO_BAN', label: 'Lương cơ bản theo hợp đồng/phụ lục hiệu lực cuối kỳ' },
  { code: 'LUONG_DONG_BH', label: 'Lương đóng bảo hiểm theo hợp đồng/phụ lục' },
  { code: 'TONG_PHU_CAP', label: 'Tổng các khoản phụ cấp ghi trong hợp đồng' },
  { code: 'HD_THU_VIEC', label: '1 nếu là hợp đồng thử việc, ngược lại 0' },
  { code: 'HD_DUOI_3_THANG', label: '1 nếu là hợp đồng dưới 3 tháng, ngược lại 0' },
  { code: 'NGAY_CONG', label: 'Ngày công hưởng lương (bảng công đã khóa)' },
  { code: 'CONG_CHUAN', label: 'Số ngày làm việc chuẩn của tháng' },
  { code: 'NGAY_LAM_THUC_TE', label: 'Số ngày đi làm thực tế' },
  { code: 'NGAY_LAM_NGAY_NGHI', label: 'Số ngày đi làm vào ngày nghỉ' },
  { code: 'NGAY_PHEP', label: 'Số ngày nghỉ phép có lương' },
  { code: 'NGAY_LE', label: 'Số ngày nghỉ lễ hưởng lương' },
  { code: 'NGAY_KHONG_LUONG', label: 'Số ngày nghỉ không lương' },
  { code: 'NGAY_VANG', label: 'Số ngày vắng không phép' },
  { code: 'NGAY_KHONG_HUONG_LUONG', label: 'Công chuẩn trừ ngày công hưởng lương' },
  { code: 'SO_LAN_DI_MUON', label: 'Số lần đi muộn' },
  { code: 'SO_LAN_VE_SOM', label: 'Số lần về sớm' },
  { code: 'GIO_CHUAN_NGAY', label: 'Số giờ làm chuẩn mỗi ngày' },
  { code: 'GIO_OT_NGAY_THUONG', label: 'Giờ tăng ca ngày thường' },
  { code: 'GIO_OT_NGAY_NGHI', label: 'Giờ tăng ca ngày nghỉ hằng tuần' },
  { code: 'GIO_OT_NGAY_LE', label: 'Giờ tăng ca ngày lễ' },
  { code: 'SO_NGUOI_PHU_THUOC', label: 'Số người phụ thuộc đăng ký giảm trừ' },
  { code: 'THUONG', label: 'Thưởng nhập tay trong kỳ' },
  { code: 'KHAU_TRU_KHAC', label: 'Khoản khấu trừ khác nhập tay' },
  { code: 'TRO_CAP_THOI_VIEC', label: 'Trợ cấp thôi việc (chốt lương cuối)' },
  { code: 'TIEN_PHEP_CON_LAI', label: 'Tiền phép năm chưa nghỉ (chốt lương cuối)' },
  { code: AGGREGATE_GROSS, label: 'Tổng các khoản thu nhập' },
  { code: AGGREGATE_TAXABLE, label: 'Tổng thu nhập chịu thuế' },
  { code: 'LUONG_TOI_THIEU_VUNG', label: 'Lương tối thiểu của vùng doanh nghiệp (từ tham số)' },
];

export const BUILTIN_VARIABLE_CODES = new Set(PAYROLL_VARIABLES.map((variable) => variable.code));

export interface DefaultParameter {
  code: string;
  effectiveFrom: string;
  value: number;
  description: string;
}

const p = (code: string, effectiveFrom: string, value: number, description: string): DefaultParameter => ({ code, effectiveFrom, value, description });

export const DEFAULT_PARAMETERS: DefaultParameter[] = [
  p('VUNG_DOANH_NGHIEP', '2024-07-01', 1, 'Vùng lương tối thiểu nơi doanh nghiệp hoạt động (1-4)'),
  p('LTTV_VUNG_1', '2024-07-01', 4_960_000, 'Lương tối thiểu vùng I - NĐ 74/2024'),
  p('LTTV_VUNG_2', '2024-07-01', 4_410_000, 'Lương tối thiểu vùng II - NĐ 74/2024'),
  p('LTTV_VUNG_3', '2024-07-01', 3_860_000, 'Lương tối thiểu vùng III - NĐ 74/2024'),
  p('LTTV_VUNG_4', '2024-07-01', 3_450_000, 'Lương tối thiểu vùng IV - NĐ 74/2024'),
  p('LTTV_VUNG_1', '2026-01-01', 5_310_000, 'Lương tối thiểu vùng I - NĐ 293/2025'),
  p('LTTV_VUNG_2', '2026-01-01', 4_730_000, 'Lương tối thiểu vùng II - NĐ 293/2025'),
  p('LTTV_VUNG_3', '2026-01-01', 4_140_000, 'Lương tối thiểu vùng III - NĐ 293/2025'),
  p('LTTV_VUNG_4', '2026-01-01', 3_700_000, 'Lương tối thiểu vùng IV - NĐ 293/2025'),
  p('LTTV_VUNG_1', '2027-01-01', 5_700_000, 'Lương tối thiểu vùng I từ 01/01/2027'),
  p('LTTV_VUNG_2', '2027-01-01', 5_080_000, 'Lương tối thiểu vùng II từ 01/01/2027'),
  p('LTTV_VUNG_3', '2027-01-01', 4_450_000, 'Lương tối thiểu vùng III từ 01/01/2027'),
  p('LTTV_VUNG_4', '2027-01-01', 4_040_000, 'Lương tối thiểu vùng IV từ 01/01/2027'),
  p('LUONG_THAM_CHIEU', '2024-07-01', 2_340_000, 'Mức lương cơ sở - NĐ 73/2024'),
  p('LUONG_THAM_CHIEU', '2026-07-01', 2_530_000, 'Mức tham chiếu thay lương cơ sở'),
  p('HE_SO_TRAN_BHXH', '2025-07-01', 20, 'Trần lương đóng BHXH, BHYT = hệ số × mức tham chiếu'),
  p('HE_SO_TRAN_BHTN', '2025-07-01', 20, 'Trần lương đóng BHTN = hệ số × lương tối thiểu vùng'),
  p('TY_LE_BHXH_NLD', '2025-07-01', 0.08, 'BHXH phần người lao động'),
  p('TY_LE_BHYT_NLD', '2025-07-01', 0.015, 'BHYT phần người lao động'),
  p('TY_LE_BHTN_NLD', '2025-07-01', 0.01, 'BHTN phần người lao động'),
  p('TY_LE_BHXH_DN', '2025-07-01', 0.175, 'BHXH phần doanh nghiệp (gồm 0,5% TNLĐ-BNN)'),
  p('TY_LE_BHYT_DN', '2025-07-01', 0.03, 'BHYT phần doanh nghiệp'),
  p('TY_LE_BHTN_DN', '2025-07-01', 0.01, 'BHTN phần doanh nghiệp'),
  p('TY_LE_KPCD', '2025-07-01', 0.02, 'Kinh phí công đoàn doanh nghiệp đóng'),
  p('GIAM_TRU_BAN_THAN', '2020-07-01', 11_000_000, 'Giảm trừ gia cảnh bản thân - NQ 954/2020'),
  p('GIAM_TRU_PHU_THUOC', '2020-07-01', 4_400_000, 'Giảm trừ mỗi người phụ thuộc - NQ 954/2020'),
  p('GIAM_TRU_BAN_THAN', '2026-01-01', 15_500_000, 'Giảm trừ gia cảnh bản thân - NQ 110/2025'),
  p('GIAM_TRU_PHU_THUOC', '2026-01-01', 6_200_000, 'Giảm trừ mỗi người phụ thuộc - NQ 110/2025'),
  p('NGUONG_KHAU_TRU_10', '2015-01-01', 2_000_000, 'HĐ dưới 3 tháng/thử việc: khấu trừ khi thu nhập từ mức này'),
  p('TY_LE_KHAU_TRU_10', '2015-01-01', 0.1, 'HĐ dưới 3 tháng/thử việc: tỷ lệ khấu trừ'),
  // Bieu thue luy tien tung phan theo thang - bieu 7 bac cu va bieu 5 bac ap dung tu ky tinh thue 2026.
  p('THUE_SO_BAC', '2009-01-01', 7, 'Số bậc biểu thuế lũy tiến'),
  ...[5, 10, 18, 32, 52, 80].map((m, i) => p(`THUE_BAC_${i + 1}_DEN`, '2009-01-01', m * 1_000_000, `Ngưỡng trên bậc ${i + 1} (biểu 7 bậc)`)),
  ...[0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35].map((r, i) => p(`THUE_BAC_${i + 1}_TY_LE`, '2009-01-01', r, `Thuế suất bậc ${i + 1} (biểu 7 bậc)`)),
  p('THUE_SO_BAC', '2026-01-01', 5, 'Số bậc biểu thuế lũy tiến - Luật Thuế TNCN 2025'),
  ...[10, 30, 60, 100].map((m, i) => p(`THUE_BAC_${i + 1}_DEN`, '2026-01-01', m * 1_000_000, `Ngưỡng trên bậc ${i + 1} (biểu 5 bậc)`)),
  ...[0.05, 0.1, 0.2, 0.3, 0.35].map((r, i) => p(`THUE_BAC_${i + 1}_TY_LE`, '2026-01-01', r, `Thuế suất bậc ${i + 1} (biểu 5 bậc)`)),
];

const c = (code: string, name: string, kind: SalaryComponentKind, formula: string, taxable = false): ComponentDef => ({ code, name, kind, formula, taxable });
const { EARNING, DEDUCTION, EMPLOYER, INFO } = SalaryComponentKind;
const NO_INSURANCE = 'NGAY_KHONG_HUONG_LUONG >= 14';

export const DEFAULT_COMPONENTS: ComponentDef[] = [
  c('DON_GIA_GIO', 'Đơn giá giờ công', INFO, 'LUONG_CO_BAN / CONG_CHUAN / GIO_CHUAN_NGAY'),
  c('LUONG_TINH_BH', 'Lương tính BHXH, BHYT', INFO, `IF(${NO_INSURANCE}; 0; MIN(LUONG_DONG_BH; HE_SO_TRAN_BHXH * LUONG_THAM_CHIEU))`),
  c('LUONG_TINH_BHTN', 'Lương tính BHTN', INFO, `IF(${NO_INSURANCE}; 0; MIN(LUONG_DONG_BH; HE_SO_TRAN_BHTN * LUONG_TOI_THIEU_VUNG))`),
  c('LUONG_THOI_GIAN', 'Lương theo ngày công', EARNING, 'LUONG_CO_BAN * NGAY_CONG / CONG_CHUAN', true),
  c('PHU_CAP', 'Phụ cấp theo hợp đồng', EARNING, 'TONG_PHU_CAP * NGAY_CONG / CONG_CHUAN', true),
  c('LUONG_TANG_CA', 'Lương tăng ca (phần 100%)', EARNING, 'DON_GIA_GIO * (GIO_OT_NGAY_THUONG + GIO_OT_NGAY_NGHI + GIO_OT_NGAY_LE)', true),
  c('PHU_TROI_TANG_CA', 'Phụ trội tăng ca (miễn thuế)', EARNING, 'DON_GIA_GIO * (GIO_OT_NGAY_THUONG * 0.5 + GIO_OT_NGAY_NGHI * 1 + GIO_OT_NGAY_LE * 2)'),
  c('THUONG_KY', 'Thưởng', EARNING, 'THUONG', true),
  c('TIEN_PHEP_CHUA_NGHI', 'Tiền phép năm chưa nghỉ', EARNING, 'TIEN_PHEP_CON_LAI', true),
  c('TC_THOI_VIEC', 'Trợ cấp thôi việc', EARNING, 'TRO_CAP_THOI_VIEC'),
  c('BHXH_NLD', 'BHXH (người lao động)', DEDUCTION, 'LUONG_TINH_BH * TY_LE_BHXH_NLD'),
  c('BHYT_NLD', 'BHYT (người lao động)', DEDUCTION, 'LUONG_TINH_BH * TY_LE_BHYT_NLD'),
  c('BHTN_NLD', 'BHTN (người lao động)', DEDUCTION, 'LUONG_TINH_BHTN * TY_LE_BHTN_NLD'),
  c(
    'THUE_TNCN',
    'Thuế TNCN',
    DEDUCTION,
    'IF(HD_DUOI_3_THANG + HD_THU_VIEC > 0; IF(THU_NHAP_CHIU_THUE >= NGUONG_KHAU_TRU_10; THU_NHAP_CHIU_THUE * TY_LE_KHAU_TRU_10; 0); ' +
      'THUE_LUY_TIEN(MAX(0; THU_NHAP_CHIU_THUE - BHXH_NLD - BHYT_NLD - BHTN_NLD - GIAM_TRU_BAN_THAN - GIAM_TRU_PHU_THUOC * SO_NGUOI_PHU_THUOC)))',
  ),
  c('KHAU_TRU_KHAC_KY', 'Khấu trừ khác', DEDUCTION, 'KHAU_TRU_KHAC'),
  c('BHXH_DN', 'BHXH (doanh nghiệp)', EMPLOYER, 'LUONG_TINH_BH * TY_LE_BHXH_DN'),
  c('BHYT_DN', 'BHYT (doanh nghiệp)', EMPLOYER, 'LUONG_TINH_BH * TY_LE_BHYT_DN'),
  c('BHTN_DN', 'BHTN (doanh nghiệp)', EMPLOYER, 'LUONG_TINH_BHTN * TY_LE_BHTN_DN'),
  c('KPCD_DN', 'Kinh phí công đoàn', EMPLOYER, 'LUONG_TINH_BH * TY_LE_KPCD'),
];

export interface ContractTerms {
  baseSalary: number;
  insuranceSalary: number;
  allowances: ContractAllowance[];
}

export interface PayslipVariableInput {
  terms: ContractTerms;
  contractType: LaborContractType;
  row: TimesheetRow | null;
  days: TimesheetDay[];
  standardDays: number;
  hoursPerDay: number;
  dependents: number;
  manual: PayslipManualInputs;
  severance: number;
  unusedLeaveAmount: number;
  params: Record<string, number>;
}

/** Gio OT thuc te theo loai ngay: le > ngay nghi hang tuan > ngay thuong (dung he so cua OvertimeRequest). */
export function splitOvertimeHours(days: TimesheetDay[]): { weekday: number; weekend: number; holiday: number } {
  const split = { weekday: 0, weekend: 0, holiday: 0 };
  for (const day of days) {
    if (!day.otHours) continue;
    if (day.holidayName) split.holiday += day.otHours;
    else if (!day.isWorkingDay) split.weekend += day.otHours;
    else split.weekday += day.otHours;
  }
  return split;
}

export function buildPayslipVariables(input: PayslipVariableInput): Record<string, number> {
  const row = input.row;
  const ot = splitOvertimeHours(input.days);
  const paidDays = row?.paidDays ?? 0;
  const variables: Record<string, number> = {
    ...input.params,
    LUONG_CO_BAN: input.terms.baseSalary,
    LUONG_DONG_BH: input.terms.insuranceSalary,
    TONG_PHU_CAP: input.terms.allowances.reduce((sum, allowance) => sum + allowance.amount, 0),
    HD_THU_VIEC: input.contractType === LaborContractType.PROBATION ? 1 : 0,
    HD_DUOI_3_THANG: input.contractType === LaborContractType.SHORT_TERM ? 1 : 0,
    NGAY_CONG: paidDays,
    CONG_CHUAN: input.standardDays,
    NGAY_LAM_THUC_TE: row?.actualDays ?? 0,
    NGAY_LAM_NGAY_NGHI: row?.offDayWorkDays ?? 0,
    NGAY_PHEP: row?.paidLeaveDays ?? 0,
    NGAY_LE: row?.paidHolidayDays ?? 0,
    NGAY_KHONG_LUONG: row?.unpaidLeaveDays ?? 0,
    NGAY_VANG: row?.absentDays ?? 0,
    NGAY_KHONG_HUONG_LUONG: Math.max(0, input.standardDays - paidDays),
    SO_LAN_DI_MUON: row?.lateCount ?? 0,
    SO_LAN_VE_SOM: row?.earlyLeaveCount ?? 0,
    GIO_CHUAN_NGAY: input.hoursPerDay,
    GIO_OT_NGAY_THUONG: Math.round(ot.weekday * 10) / 10,
    GIO_OT_NGAY_NGHI: Math.round(ot.weekend * 10) / 10,
    GIO_OT_NGAY_LE: Math.round(ot.holiday * 10) / 10,
    SO_NGUOI_PHU_THUOC: input.dependents,
    THUONG: input.manual.THUONG,
    KHAU_TRU_KHAC: input.manual.KHAU_TRU_KHAC,
    TRO_CAP_THOI_VIEC: input.severance,
    TIEN_PHEP_CON_LAI: input.unusedLeaveAmount,
  };
  for (const allowance of input.terms.allowances) variables[allowance.code] = (variables[allowance.code] ?? 0) + allowance.amount;
  return variables;
}
