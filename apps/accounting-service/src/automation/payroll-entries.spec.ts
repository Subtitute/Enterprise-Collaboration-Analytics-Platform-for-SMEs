import { DEFAULT_ACCOUNT_MAPPING } from '../entities/accounting-settings.entity';
import { payrollEntries } from './payroll-entries';

// 10/12/2026: hach toan luong tu tong ky luong.
describe('payrollEntries', () => {
  it('thu nhap ve 334, khau tru va DN dong ve dung tai khoan 338x/3335; INFO bo qua; thanh phan tu tao ve 3388', () => {
    const lines = payrollEntries(
      [
        { code: 'LUONG_THOI_GIAN', name: 'Lương', kind: 'EARNING', amount: 30_000_000 },
        { code: 'PHU_CAP', name: 'Phụ cấp', kind: 'EARNING', amount: 1_460_000 },
        { code: 'BHXH_NLD', name: 'BHXH', kind: 'DEDUCTION', amount: 2_400_000 },
        { code: 'THUE_TNCN', name: 'Thuế TNCN', kind: 'DEDUCTION', amount: 350_000 },
        { code: 'TAM_UNG', name: 'Trừ tạm ứng', kind: 'DEDUCTION', amount: 1_000_000 },
        { code: 'BHXH_DN', name: 'BHXH DN', kind: 'EMPLOYER', amount: 5_250_000 },
        { code: 'KPCD_DN', name: 'KPCĐ', kind: 'EMPLOYER', amount: 600_000 },
        { code: 'DON_GIA_GIO', name: 'Đơn giá', kind: 'INFO', amount: 170_000 },
        { code: 'BHTN_NLD', name: 'BHTN', kind: 'DEDUCTION', amount: 0 },
      ],
      DEFAULT_ACCOUNT_MAPPING,
    );
    expect(lines.map((l) => [l.debitAccount, l.creditAccount, l.amount])).toEqual([
      ['6422', '334', 31_460_000],
      ['334', '3383', 2_400_000],
      ['334', '3335', 350_000],
      ['334', '3388', 1_000_000],
      ['6422', '3383', 5_250_000],
      ['6422', '3382', 600_000],
    ]);
  });
});
