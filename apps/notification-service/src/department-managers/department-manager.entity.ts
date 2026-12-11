import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * 23/09/2026: read-model truong phong (dong bo tu EVENT_TYPES.DEPARTMENT_MANAGER_CHANGED).
 * 10/12/2026: chuyen tu MongoDB (collection `department_managers`) sang PostgreSQL.
 */
@Entity('department_managers')
@Index('idx_department_managers_manager', ['organizationId', 'managerId'])
export class DepartmentManager {
  @PrimaryColumn({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @PrimaryColumn({ name: 'department_id', type: 'uuid' })
  departmentId: string;

  @Column({ name: 'manager_id', type: 'uuid', nullable: true })
  managerId: string | null;

  // 10/12/2026: phong cha (cay phong ban) - de do nguoc len tim Quan ly gan nhat khi co don cho duyet.
  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId: string | null;
}
