import { Column, Entity, PrimaryColumn } from 'typeorm';

/** 10/12/2026: bo dem so chung tu/hoa don theo (to chuc, tien to, nam) - tang nguyen tu bang UPSERT. */
@Entity('voucher_sequences')
export class VoucherSequence {
  @PrimaryColumn({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @PrimaryColumn({ type: 'varchar', length: 20 })
  prefix: string;

  @PrimaryColumn({ type: 'int' })
  year: number;

  @Column({ name: 'last_no', type: 'int', default: 0 })
  lastNo: number;
}
