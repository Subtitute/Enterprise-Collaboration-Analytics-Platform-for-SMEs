import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/** 10/12/2026: thong tin thue TNCN cua nhan vien - so nguoi phu thuoc thay doi doc lap voi hop dong. */
@Entity('payroll_profiles')
@Index(['organizationId', 'userId'], { unique: true })
export class PayrollProfile extends AppBaseEntity {
  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'int', default: 0 })
  dependents: number;

  @Column({ name: 'tax_code', type: 'varchar', length: 20, nullable: true })
  taxCode?: string | null;
}
