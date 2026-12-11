import { Injectable, OnModuleInit } from '@nestjs/common';
import { EntityManager, In, IsNull } from 'typeorm';
import { DepartmentManagerChangedPayload, EVENT_TYPES, UserDepartmentChangedPayload } from '@app/common-dto';
import { TrashService, restoreRows } from '@app/common-guard';
import { Department } from '../entities/department.entity';
import { Permission } from '../entities/permission.entity';
import { Role } from '../entities/role.entity';
import { User } from '../entities/user.entity';
import { OutboxService } from '../outbox/outbox.service';

/**
 * 10/12/2026: khoi phuc phong ban va vai tro tu thung rac (giu nguyen id).
 * - Phong ban: phong cha/truong phong khong con thi bo trong; nhan vien cu chua sang phong khac thi gan lai, phat su
 *   kien de cac read-model cap nhat.
 * - Vai tro: gan lai cac quyen con ton tai; khong tu gan lai nguoi giu (luc xoa vai tro da khong con ai giu).
 */
@Injectable()
export class IamTrashHandlers implements OnModuleInit {
  constructor(
    private readonly trashService: TrashService,
    private readonly outboxService: OutboxService,
  ) {}

  onModuleInit(): void {
    this.trashService.register('department', {
      restore: async (manager, item, actorId) => {
        const snapshot = item.snapshot as unknown as { department: Department; memberIds: string[] };
        const department = { ...snapshot.department };
        if (department.parentId && !(await manager.exists(Department, { where: { id: department.parentId, organizationId: item.organizationId } }))) department.parentId = null;
        if (department.managerId && !(await manager.exists(User, { where: { id: department.managerId, organizationId: item.organizationId } }))) department.managerId = null;
        await restoreRows(manager, Department, [department]);
        const managerPayload: DepartmentManagerChangedPayload = { departmentId: department.id, managerId: department.managerId ?? null, actorId, parentId: department.parentId ?? null };
        await this.emit(manager, item.organizationId, EVENT_TYPES.DEPARTMENT_MANAGER_CHANGED, managerPayload);
        const members = snapshot.memberIds.length
          ? await manager.find(User, { where: { id: In(snapshot.memberIds), organizationId: item.organizationId, departmentId: IsNull() } })
          : [];
        for (const user of members) {
          await manager.update(User, { id: user.id }, { departmentId: department.id });
          const payload: UserDepartmentChangedPayload = { userId: user.id, departmentId: department.id, actorId };
          await this.emit(manager, item.organizationId, EVENT_TYPES.USER_DEPARTMENT_CHANGED, payload);
        }
      },
    });
    this.trashService.register('role', {
      restore: async (manager, item) => {
        const snapshot = item.snapshot as unknown as { role: Omit<Role, 'permissions' | 'users'>; permissionKeys: string[] };
        await restoreRows(manager, Role, [snapshot.role]);
        const permissions = snapshot.permissionKeys.length ? await manager.find(Permission, { where: { key: In(snapshot.permissionKeys) } }) : [];
        await manager.createQueryBuilder().relation(Role, 'permissions').of(snapshot.role.id).add(permissions.map((permission) => permission.id));
      },
    });
  }

  private emit(manager: EntityManager, organizationId: string, eventType: string, payload: object): Promise<void> {
    return this.outboxService.record(manager, { eventType, organizationId, producer: 'iam-service', payload: payload as Record<string, unknown> });
  }
}
