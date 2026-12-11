import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * 10/12/2026: ky ke toan theo thang. Khong co dong nghia la dang mo; khoa so (CLOSED) thi da ket chuyen va khong ghi
 * so/huy chung tu trong thang do duoc nua.
 */
@Entity('fiscal_periods')
export class FiscalPeriod {
  @PrimaryColumn({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @PrimaryColumn({ type: 'varchar', length: 7 })
  month: string;

  @Column({ type: 'varchar', length: 10 })
  status: 'OPEN' | 'CLOSED';

  @Column({ name: 'closing_voucher_id', type: 'uuid', nullable: true })
  closingVoucherId: string | null;

  @Column({ name: 'closed_by', type: 'uuid', nullable: true })
  closedBy: string | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}
