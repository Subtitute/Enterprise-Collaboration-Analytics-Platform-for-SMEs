import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * 11/12/2026: read-model cay phong ban (tu su kien iam.department.manager_changed, co parentId) - de phong con chua
 * duoc gan lich lam viec ke thua lich cua phong cha.
 */
@Entity('dim_departments')
export class DimDepartment {
  @PrimaryColumn({ name: 'department_id', type: 'uuid' })
  departmentId: string;

  @Index()
  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId: string | null;
}
