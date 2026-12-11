import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { numericTransformer } from '../common/numeric.transformer';
import { Voucher } from './voucher.entity';

/** 10/12/2026: 1 dong dinh khoan cua chung tu: No `debitAccount` / Co `creditAccount` so tien `amount`. */
@Entity('voucher_lines')
@Index(['voucherId'])
export class VoucherLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'voucher_id', type: 'uuid' })
  voucherId: string;

  @ManyToOne(() => Voucher, (voucher) => voucher.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'voucher_id' })
  voucher: Voucher;

  @Column({ name: 'line_no', type: 'int' })
  lineNo: number;

  @Column({ name: 'debit_account', type: 'varchar', length: 20 })
  debitAccount: string;

  @Column({ name: 'credit_account', type: 'varchar', length: 20 })
  creditAccount: string;

  @Column({ type: 'numeric', precision: 18, scale: 2, transformer: numericTransformer })
  amount: number;

  @Column({ name: 'debit_partner_id', type: 'uuid', nullable: true })
  debitPartnerId: string | null;

  @Column({ name: 'credit_partner_id', type: 'uuid', nullable: true })
  creditPartnerId: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;
}
