import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

export type PayrollRunStatus = 'DRAFT' | 'LOCKED';

export interface PayrollRunTotals {
  employees: number;
  gross: number;
  deductions: number;
  net: number;
  employerCost: number;
}

/**
 * 10/12/2026: ky luong theo thang. Chi tinh duoc khi ky cong cung thang da khoa; DRAFT con tinh lai/sua
 * khoan nhap tay, LOCKED thi phieu luong duoc phat hanh cho nhan vien va khong sua nua.
 */
@Entity('payroll_runs')
@Index(['organizationId', 'year', 'month'], { unique: true })
export class PayrollRun extends AppBaseEntity {
  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'int' })
  year: number;

  @Column({ type: 'int' })
  month: number;

  @Column({ type: 'varchar', length: 10, default: 'DRAFT' })
  status: PayrollRunStatus;

  @Column({ type: 'jsonb', default: () => `'{"employees":0,"gross":0,"deductions":0,"net":0,"employerCost":0}'` })
  totals: PayrollRunTotals;

  /** Nhan vien co mat trong bang cong nhung chua co hop dong hieu luc trong thang - khong co phieu luong. */
  @Column({ name: 'missing_contract_user_ids', type: 'jsonb', default: () => `'[]'` })
  missingContractUserIds: string[];

  @Column({ name: 'calculated_at', type: 'timestamptz', nullable: true })
  calculatedAt?: Date | null;

  @Column({ name: 'calculated_by', type: 'uuid', nullable: true })
  calculatedBy?: string | null;

  @Column({ name: 'locked_at', type: 'timestamptz', nullable: true })
  lockedAt?: Date | null;

  @Column({ name: 'locked_by', type: 'uuid', nullable: true })
  lockedBy?: string | null;
}
