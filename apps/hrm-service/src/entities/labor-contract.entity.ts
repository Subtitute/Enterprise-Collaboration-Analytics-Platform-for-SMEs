import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';

/**
 * 10/12/2026: loai hop dong. Dieu 20 BLLD 2019 chi con 2 loai HDLD (khong xac dinh / xac dinh thoi han
 * toi da 36 thang); them thu viec (Dieu 24-27) va HD duoi 3 thang vi 2 loai nay doi cach tinh BH/thue.
 */
export enum LaborContractType {
  INDEFINITE = 'INDEFINITE',
  FIXED_TERM = 'FIXED_TERM',
  PROBATION = 'PROBATION',
  SHORT_TERM = 'SHORT_TERM',
}

export interface ContractAllowance {
  /** Ma bien dung trong cong thuc luong, vd PC_AN_TRUA. */
  code: string;
  name: string;
  amount: number;
}

export type LaborContractStatus = 'ACTIVE' | 'TERMINATED';

/**
 * 10/12/2026: hop dong lao dong. Dieu khoan goc giu nguyen; thay doi luong/phu cap/gia han di qua phu
 * luc (contract_appendices) de con lich su. Het han la trang thai suy ra tu ngay ket thuc, khong luu.
 */
@Entity('labor_contracts')
export class LaborContract extends AppBaseEntity {
  @Index()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'contract_number', type: 'varchar', length: 50 })
  contractNumber: string;

  @Column({ type: 'enum', enum: LaborContractType })
  type: LaborContractType;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate: string | null;

  @Column({ name: 'base_salary', type: 'double precision' })
  baseSalary: number;

  @Column({ name: 'insurance_salary', type: 'double precision' })
  insuranceSalary: number;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  allowances: ContractAllowance[];

  /** Ban PDF luu o Document Service. */
  @Column({ name: 'document_id', type: 'uuid', nullable: true })
  documentId?: string | null;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @Column({ type: 'varchar', length: 12, default: 'ACTIVE' })
  status: LaborContractStatus;

  @Column({ name: 'terminated_on', type: 'date', nullable: true })
  terminatedOn?: string | null;

  @Column({ name: 'termination_reason', type: 'text', nullable: true })
  terminationReason?: string | null;

  /** Ngay het han da gui nhac - gia han sang ngay moi thi nhac lai. */
  @Column({ name: 'expiry_notified_for', type: 'date', nullable: true })
  expiryNotifiedFor?: string | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
