import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/**
 * 10/12/2026: tham so phap ly cua bang luong (muc tham chieu, luong toi thieu vung, ty le bao hiem,
 * giam tru gia canh, bieu thue...) theo NGAY HIEU LUC. Moi lan Nha nuoc doi muc, ke toan them 1 dong
 * moi voi ngay hieu luc moi thay vi sua dong cu - ky luong cu van tinh dung theo muc cua thoi diem do.
 */
@Entity('payroll_parameters')
@Index(['organizationId', 'code', 'effectiveFrom'], { unique: true })
export class PayrollParameter extends AppBaseEntity {
  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 60 })
  code: string;

  @Column({ name: 'effective_from', type: 'date' })
  effectiveFrom: string;

  @Column({ type: 'double precision' })
  value: number;

  @Column({ type: 'text', nullable: true })
  description?: string | null;
}
