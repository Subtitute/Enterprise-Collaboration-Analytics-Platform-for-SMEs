import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../common/numeric.transformer';

/**
 * Tai khoan mac dinh dung khi he thong tu sinh chung tu (hoa don, kho, luong, ngan hang). Ke toan doi duoc, vd hach
 * toan luong vao 6421 thay vi 6422.
 */
export interface AccountMapping {
  cash: string;
  bank: string;
  receivable: string;
  payable: string;
  revenue: string;
  vatOutput: string;
  vatInput: string;
  salaryExpense: string;
  salaryPayable: string;
  socialInsurance: string;
  healthInsurance: string;
  unemploymentInsurance: string;
  unionFee: string;
  personalIncomeTax: string;
}

export const DEFAULT_ACCOUNT_MAPPING: AccountMapping = {
  cash: '1111',
  bank: '1121',
  receivable: '131',
  payable: '331',
  revenue: '5111',
  vatOutput: '33311',
  vatInput: '1331',
  salaryExpense: '6422',
  salaryPayable: '334',
  socialInsurance: '3383',
  healthInsurance: '3384',
  unemploymentInsurance: '3385',
  unionFee: '3382',
  personalIncomeTax: '3335',
};

/** 10/12/2026: cau hinh ke toan cua 1 to chuc - thong tin in tren hoa don, ky hieu hoa don, thue suat mac dinh. */
@Entity('accounting_settings')
export class AccountingSettings {
  @PrimaryColumn({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'company_name', type: 'varchar', length: 255, default: '' })
  companyName: string;

  @Column({ name: 'tax_code', type: 'varchar', length: 20, default: '' })
  taxCode: string;

  @Column({ type: 'varchar', length: 500, default: '' })
  address: string;

  @Column({ type: 'varchar', length: 30, default: '' })
  phone: string;

  @Column({ name: 'bank_info', type: 'varchar', length: 255, default: '' })
  bankInfo: string;

  @Column({ name: 'invoice_series', type: 'varchar', length: 20, default: 'HD' })
  invoiceSeries: string;

  @Column({ name: 'default_vat_rate', type: 'numeric', precision: 5, scale: 2, default: 10, transformer: numericTransformer })
  defaultVatRate: number;

  /** Ngay bat dau ghi so tren he thong - so du dau ky tinh tai ngay nay. */
  @Column({ name: 'opening_date', type: 'date', nullable: true })
  openingDate: string | null;

  @Column({ name: 'account_mapping', type: 'jsonb', default: () => `'${JSON.stringify(DEFAULT_ACCOUNT_MAPPING)}'` })
  accountMapping: AccountMapping;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
