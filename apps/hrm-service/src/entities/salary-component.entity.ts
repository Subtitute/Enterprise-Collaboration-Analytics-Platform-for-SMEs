import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/**
 * 10/12/2026: loai thanh phan luong. EARNING cong vao tong thu nhap, DEDUCTION tru vao luong nhan vien,
 * EMPLOYER la chi phi doanh nghiep dong them (BH phan cong ty, KPCD), INFO la gia tri trung gian
 * (vd don gia gio) chi de cac cong thuc khac tham chieu.
 */
export enum SalaryComponentKind {
  EARNING = 'EARNING',
  DEDUCTION = 'DEDUCTION',
  EMPLOYER = 'EMPLOYER',
  INFO = 'INFO',
}

/**
 * 10/12/2026: thanh phan luong = 1 cong thuc kieu Excel tren cac bien dinh san (xem payroll-engine.ts).
 * Du an khong nham vao 1 cong ty cu the nen khong co cong thuc luong "chinh thuc": BH va thue TNCN cung
 * chi la thanh phan co cong thuc mac dinh theo luat, ke toan sua duoc.
 */
@Entity('salary_components')
@Index(['organizationId', 'code'], { unique: true })
export class SalaryComponent extends AppBaseEntity {
  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 60 })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'enum', enum: SalaryComponentKind })
  kind: SalaryComponentKind;

  @Column({ type: 'text' })
  formula: string;

  /** Chi co nghia voi EARNING: khoan nay co tinh vao thu nhap chiu thue TNCN hay khong. */
  @Column({ type: 'boolean', default: true })
  taxable: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  active: boolean;
}
