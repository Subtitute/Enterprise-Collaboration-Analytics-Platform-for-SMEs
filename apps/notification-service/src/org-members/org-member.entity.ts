import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * 17/09/2026: read-model thanh vien to chuc (dong bo tu su kien IAM) de fan-out thong bao toan to chuc va
 * xac dinh pham vi xem thong bao cua truong phong.
 * 10/12/2026: chuyen tu MongoDB (collection `org_members`) sang PostgreSQL.
 */
@Entity('org_members')
@Index('idx_org_members_department', ['organizationId', 'departmentId'])
export class OrgMember {
  @PrimaryColumn({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'department_id', type: 'uuid', nullable: true })
  departmentId: string | null;
}
