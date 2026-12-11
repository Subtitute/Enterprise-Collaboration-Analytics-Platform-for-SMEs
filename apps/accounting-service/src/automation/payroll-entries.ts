import type { PayrollRunLockedPayload } from '@app/common-dto';
import type { AccountMapping } from '../entities/accounting-settings.entity';
import { EntryLineInput, roundMoney } from '../ledger/ledger-rules';

// 10/12/2026: dinh khoan hach toan luong tu tong ky luong (TT133):
//  - Tong thu nhap (EARNING):        No chi phi luong / Co 334
//  - Khau tru NLD (DEDUCTION):       No 334 / Co 3383 (BHXH), 3384 (BHYT), 3385 (BHTN), 3335 (thue TNCN), 3388 (khac)
//  - Doanh nghiep dong (EMPLOYER):   No chi phi luong / Co 3383, 3384, 3385, 3382 (KPCD), 3388 (khac)
// Thanh phan tu tao (ma khong nam trong bang duoi) di theo loai: khau tru/DN dong khac -> 3388.

type Components = PayrollRunLockedPayload['components'];

const DEDUCTION_TARGET: Record<string, keyof AccountMapping> = {
  BHXH_NLD: 'socialInsurance',
  BHYT_NLD: 'healthInsurance',
  BHTN_NLD: 'unemploymentInsurance',
  THUE_TNCN: 'personalIncomeTax',
};

const EMPLOYER_TARGET: Record<string, keyof AccountMapping> = {
  BHXH_DN: 'socialInsurance',
  BHYT_DN: 'healthInsurance',
  BHTN_DN: 'unemploymentInsurance',
  KPCD_DN: 'unionFee',
};

export const OTHER_PAYABLE = '3388';

export function payrollEntries(components: Components, mapping: AccountMapping): EntryLineInput[] {
  const lines: EntryLineInput[] = [];
  const gross = roundMoney(components.filter((c) => c.kind === 'EARNING').reduce((s, c) => s + c.amount, 0));
  if (gross > 0) lines.push({ debitAccount: mapping.salaryExpense, creditAccount: mapping.salaryPayable, amount: gross, description: 'Tiền lương và các khoản thu nhập' });
  for (const c of components) {
    const amount = roundMoney(c.amount);
    if (amount <= 0) continue;
    if (c.kind === 'DEDUCTION') {
      const target = DEDUCTION_TARGET[c.code] ? mapping[DEDUCTION_TARGET[c.code]] : OTHER_PAYABLE;
      lines.push({ debitAccount: mapping.salaryPayable, creditAccount: target, amount, description: `Khấu trừ: ${c.name}` });
    } else if (c.kind === 'EMPLOYER') {
      const target = EMPLOYER_TARGET[c.code] ? mapping[EMPLOYER_TARGET[c.code]] : OTHER_PAYABLE;
      lines.push({ debitAccount: mapping.salaryExpense, creditAccount: target, amount, description: `Doanh nghiệp đóng: ${c.name}` });
    }
  }
  return lines;
}
