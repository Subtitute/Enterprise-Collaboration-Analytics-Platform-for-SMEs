import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

export enum PartnerKind {
  CUSTOMER = 'CUSTOMER',
  SUPPLIER = 'SUPPLIER',
  EMPLOYEE = 'EMPLOYEE',
  OTHER = 'OTHER',
}

/**
 * 10/12/2026: doi tuong cong no (khach hang, nha cung cap, nhan vien...). `externalRef` lien ket ban ghi goc o service
 * khac (khach hang CRM, nguoi dung IAM) de chung tu tu dong tim dung doi tuong.
 */
@Entity('partners')
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'kind', 'externalRef'], { unique: true, where: '"external_ref" IS NOT NULL' })
export class Partner extends AppBaseEntity {
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 30 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  kind: PartnerKind;

  @Column({ name: 'tax_code', type: 'varchar', length: 20, nullable: true })
  taxCode: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  address: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ name: 'external_ref', type: 'varchar', length: 64, nullable: true })
  externalRef: string | null;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;
}
