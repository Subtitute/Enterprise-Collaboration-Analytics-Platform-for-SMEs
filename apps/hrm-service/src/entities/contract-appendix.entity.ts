import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';
import { ContractAllowance } from './labor-contract.entity';

/**
 * 10/12/2026: phu luc hop dong (Dieu 22 BLLD 2019) - chi ghi truong thay doi, null = giu nguyen. Dieu
 * khoan tai 1 ngay = hop dong goc + cac phu luc co hieu luc den ngay do (resolveContractTerms).
 */
@Entity('contract_appendices')
export class ContractAppendix extends AppBaseEntity {
  @Index()
  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'appendix_number', type: 'varchar', length: 50 })
  appendixNumber: string;

  @Column({ name: 'effective_date', type: 'date' })
  effectiveDate: string;

  @Column({ name: 'base_salary', type: 'double precision', nullable: true })
  baseSalary?: number | null;

  @Column({ name: 'insurance_salary', type: 'double precision', nullable: true })
  insuranceSalary?: number | null;

  @Column({ type: 'jsonb', nullable: true })
  allowances?: ContractAllowance[] | null;

  /** Gia han: ngay ket thuc moi cua hop dong. */
  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate?: string | null;

  @Column({ name: 'document_id', type: 'uuid', nullable: true })
  documentId?: string | null;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
