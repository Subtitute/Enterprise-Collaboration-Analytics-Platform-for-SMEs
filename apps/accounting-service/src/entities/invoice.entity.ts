import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';
import { numericTransformer } from '../common/numeric.transformer';

export interface InvoiceLine {
  description: string;
  unit: string | null;
  quantity: number;
  unitPrice: number;
  /** Thue suat GTGT (%) cua dong, vd 0, 5, 8, 10. */
  vatRate: number;
}

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'CANCELLED';
export type InvoiceSource = 'MANUAL' | 'CRM' | 'INVENTORY';

/**
 * 10/12/2026: hoa don ban hang (noi bo, xuat PDF). Phat hanh = cap so theo ky hieu + nam va ghi so chung tu ban hang
 * (No 131 / Co doanh thu, Co thue GTGT dau ra). Hoa don tu CRM/kho vao o trang thai nhap, ke toan kiem tra roi phat hanh.
 */
@Entity('invoices')
@Index(['organizationId', 'series', 'number'], { unique: true, where: '"number" IS NOT NULL' })
@Index(['organizationId', 'source', 'sourceRef'], { unique: true, where: '"source_ref" IS NOT NULL' })
export class Invoice extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 20 })
  series: string;

  @Column({ type: 'int', nullable: true })
  number: number | null;

  @Column({ name: 'invoice_date', type: 'date' })
  invoiceDate: string;

  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId: string;

  @Column({ name: 'buyer_name', type: 'varchar', length: 255 })
  buyerName: string;

  @Column({ name: 'buyer_tax_code', type: 'varchar', length: 20, nullable: true })
  buyerTaxCode: string | null;

  @Column({ name: 'buyer_address', type: 'varchar', length: 500, nullable: true })
  buyerAddress: string | null;

  @Column({ type: 'jsonb' })
  lines: InvoiceLine[];

  @Column({ name: 'revenue_account', type: 'varchar', length: 20 })
  revenueAccount: string;

  @Column({ type: 'numeric', precision: 18, scale: 2, transformer: numericTransformer })
  subtotal: number;

  @Column({ name: 'vat_amount', type: 'numeric', precision: 18, scale: 2, transformer: numericTransformer })
  vatAmount: number;

  @Column({ type: 'numeric', precision: 18, scale: 2, transformer: numericTransformer })
  total: number;

  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: InvoiceStatus;

  @Column({ name: 'voucher_id', type: 'uuid', nullable: true })
  voucherId: string | null;

  @Column({ type: 'varchar', length: 20, default: 'MANUAL' })
  source: InvoiceSource;

  @Column({ name: 'source_ref', type: 'varchar', length: 100, nullable: true })
  sourceRef: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note: string | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @Column({ name: 'issued_by', type: 'uuid', nullable: true })
  issuedBy: string | null;

  @Column({ name: 'issued_at', type: 'timestamptz', nullable: true })
  issuedAt: Date | null;

  @Column({ name: 'cancelled_by', type: 'uuid', nullable: true })
  cancelledBy: string | null;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'cancel_reason', type: 'varchar', length: 500, nullable: true })
  cancelReason: string | null;
}
