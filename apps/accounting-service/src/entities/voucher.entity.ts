import { Column, Entity, Index, OneToMany } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';
import { numericTransformer } from '../common/numeric.transformer';
import type { VoucherType } from '../ledger/ledger-rules';
import { VoucherLine } from './voucher-line.entity';

export type VoucherStatus = 'DRAFT' | 'POSTED' | 'VOID' | 'DISMISSED';

/**
 * Nguon chung tu. MANUAL = ke toan tu nhap; cac nguon con lai do he thong sinh va duoc tach rieng (cho duyet, nhan
 * nguon) de khong lan voi so lieu nhap tay.
 */
export type VoucherSource = 'MANUAL' | 'INVOICE' | 'INVENTORY' | 'CRM' | 'PAYROLL' | 'BANK' | 'CLOSING';

/** 10/12/2026: chung tu ke toan. So chung tu chi cap khi ghi so (khong de trong so giua cac chung tu da ghi). */
@Entity('vouchers')
@Index(['organizationId', 'number'], { unique: true, where: '"number" IS NOT NULL' })
@Index(['organizationId', 'source', 'sourceRef'], { unique: true, where: '"source_ref" IS NOT NULL' })
@Index(['organizationId', 'voucherDate'])
export class Voucher extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 20 })
  type: VoucherType;

  @Column({ type: 'varchar', length: 30, nullable: true })
  number: string | null;

  @Column({ name: 'voucher_date', type: 'date' })
  voucherDate: string;

  @Column({ type: 'varchar', length: 500 })
  description: string;

  @Column({ name: 'partner_id', type: 'uuid', nullable: true })
  partnerId: string | null;

  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: VoucherStatus;

  @Column({ type: 'varchar', length: 20, default: 'MANUAL' })
  source: VoucherSource;

  @Column({ name: 'source_ref', type: 'varchar', length: 100, nullable: true })
  sourceRef: string | null;

  /** Phieu thu/bao co thanh toan cho hoa don nao (theo doi tinh trang thanh toan). */
  @Column({ name: 'invoice_id', type: 'uuid', nullable: true })
  invoiceId: string | null;

  @Column({ name: 'total_amount', type: 'numeric', precision: 18, scale: 2, default: 0, transformer: numericTransformer })
  totalAmount: number;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @Column({ name: 'posted_by', type: 'uuid', nullable: true })
  postedBy: string | null;

  @Column({ name: 'posted_at', type: 'timestamptz', nullable: true })
  postedAt: Date | null;

  @Column({ name: 'voided_by', type: 'uuid', nullable: true })
  voidedBy: string | null;

  @Column({ name: 'voided_at', type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @Column({ name: 'void_reason', type: 'varchar', length: 500, nullable: true })
  voidReason: string | null;

  @OneToMany(() => VoucherLine, (line) => line.voucher, { cascade: true })
  lines: VoucherLine[];
}
