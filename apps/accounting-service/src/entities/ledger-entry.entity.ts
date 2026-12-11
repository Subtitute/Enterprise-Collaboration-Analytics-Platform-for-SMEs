import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { numericTransformer } from '../common/numeric.transformer';
import type { LedgerKind } from '../ledger/ledger-rules';

/**
 * 10/12/2026: so cai - moi dong dinh khoan da ghi so sinh 2 dong (ben No, ben Co). Bao cao chi tong hop tu bang nay.
 * kind: NORMAL (nghiep vu), CLOSING (ket chuyen - loai khoi bao cao ket qua), OPENING (so du dau, voucher_id null).
 */
@Entity('ledger_entries')
@Index(['organizationId', 'accountCode', 'entryDate'])
@Index(['organizationId', 'entryDate'])
@Index(['voucherId'])
export class LedgerEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'voucher_id', type: 'uuid', nullable: true })
  voucherId: string | null;

  @Column({ name: 'entry_date', type: 'date' })
  entryDate: string;

  @Column({ name: 'account_code', type: 'varchar', length: 20 })
  accountCode: string;

  @Column({ name: 'partner_id', type: 'uuid', nullable: true })
  partnerId: string | null;

  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0, transformer: numericTransformer })
  debit: number;

  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0, transformer: numericTransformer })
  credit: number;

  @Column({ type: 'varchar', length: 10, default: 'NORMAL' })
  kind: LedgerKind;
}
