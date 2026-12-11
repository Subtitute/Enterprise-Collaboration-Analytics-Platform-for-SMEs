import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';
import { SalaryComponentKind } from './salary-component.entity';

export interface PayslipLine {
  code: string;
  name: string;
  kind: SalaryComponentKind;
  amount: number;
  taxable: boolean;
}

/** 10/12/2026: khoan nhap tay cua ke toan trong ky (thuong, khau tru khac). */
export interface PayslipManualInputs {
  THUONG: number;
  KHAU_TRU_KHAC: number;
}

/**
 * 10/12/2026: phieu luong 1 nhan vien trong 1 ky. Luu ca bien dau vao (variables) va tung dong ket qua
 * (lines) de phieu luong giai thich duoc "vi sao ra so nay" ke ca khi cong thuc doi o ky sau.
 */
@Entity('payslips')
@Index(['runId', 'userId'], { unique: true })
export class Payslip extends AppBaseEntity {
  @Index()
  @Column({ name: 'run_id', type: 'uuid' })
  runId: string;

  @Index()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @Column({ type: 'jsonb' })
  variables: Record<string, number>;

  @Column({ name: 'manual_inputs', type: 'jsonb' })
  manualInputs: PayslipManualInputs;

  @Column({ type: 'jsonb' })
  lines: PayslipLine[];

  @Column({ type: 'double precision' })
  gross: number;

  @Column({ name: 'taxable_income', type: 'double precision' })
  taxableIncome: number;

  @Column({ type: 'double precision' })
  deductions: number;

  @Column({ type: 'double precision' })
  net: number;

  @Column({ name: 'employer_cost', type: 'double precision' })
  employerCost: number;
}
