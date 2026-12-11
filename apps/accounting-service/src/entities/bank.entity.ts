import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';
import { numericTransformer } from '../common/numeric.transformer';

/** 10/12/2026: tai khoan ngan hang cua doanh nghiep, gan voi 1 tai khoan ke toan 112x. */
@Entity('bank_accounts')
@Index(['organizationId', 'accountNumber'], { unique: true })
export class BankAccount extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'account_number', type: 'varchar', length: 40 })
  accountNumber: string;

  @Column({ name: 'bank_name', type: 'varchar', length: 100 })
  bankName: string;

  @Column({ name: 'ledger_account', type: 'varchar', length: 20 })
  ledgerAccount: string;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;
}

export type StatementLineStatus = 'UNMATCHED' | 'MATCHED' | 'IGNORED';

/**
 * 10/12/2026: 1 dong sao ke ngan hang da nhap. `fingerprint` (ngay|so tien|tham chieu|noi dung) chong nhap trung khi
 * tai lai cung 1 sao ke. MATCHED = da khop voi 1 chung tu da ghi so (co san hoac lap tu chinh dong nay).
 */
@Entity('bank_statement_lines')
@Index(['organizationId', 'bankAccountId', 'fingerprint'], { unique: true })
@Index(['voucherId'], { unique: true, where: '"voucher_id" IS NOT NULL' })
export class BankStatementLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'bank_account_id', type: 'uuid' })
  bankAccountId: string;

  @Column({ name: 'import_id', type: 'uuid' })
  importId: string;

  @Column({ name: 'line_date', type: 'date' })
  lineDate: string;

  @Column({ type: 'varchar', length: 500 })
  description: string;

  @Column({ type: 'numeric', precision: 18, scale: 2, transformer: numericTransformer })
  amount: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  reference: string | null;

  @Column({ type: 'varchar', length: 300 })
  fingerprint: string;

  @Column({ type: 'varchar', length: 20, default: 'UNMATCHED' })
  status: StatementLineStatus;

  @Column({ name: 'voucher_id', type: 'uuid', nullable: true })
  voucherId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
