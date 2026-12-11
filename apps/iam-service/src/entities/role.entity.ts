import { Column, Entity, JoinColumn, JoinTable, ManyToMany, ManyToOne } from 'typeorm';
import type { DataScope, DefaultRoleName } from '@app/common-dto';
import { AppBaseEntity } from '../common/base.entity';
import { Organization } from './organization.entity';
import { Permission } from './permission.entity';
import { User } from './user.entity';

@Entity('roles')
export class Role extends AppBaseEntity {
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization, (org) => org.roles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  name: string;

  // 08/12/2026: vai tro tuy chinh - doanh nghiep tu tao vai tro (Ke toan, Thu kho...) va chon pham vi du
  // lieu cho tung vai tro (xem packages/common-dto/src/constants/data-scope.ts). synchronize: true tu
  // them cot; vai tro cu duoc PermissionsSeederService dien pham vi theo ten mac dinh luc khoi dong.
  @Column({ name: 'data_scope', type: 'varchar', length: 20, default: 'self' })
  dataScope: DataScope;

  // 08/12/2026: khoa on dinh cua 4 vai tro mac dinh (gia tri DefaultRoleName) - null = vai tro doanh
  // nghiep tu tao. Vai tro mac dinh khong xoa/doi ten/doi pham vi duoc; logic khong con dua vao ten.
  @Column({ name: 'system_key', type: 'varchar', length: 20, nullable: true })
  systemKey?: DefaultRoleName | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string | null;

  @ManyToMany(() => Permission, (permission) => permission.roles, { eager: true })
  @JoinTable({
    name: 'role_permissions',
    joinColumn: { name: 'role_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'permission_id', referencedColumnName: 'id' },
  })
  permissions: Permission[];

  @ManyToMany(() => User, (user) => user.roles)
  users: User[];
}
