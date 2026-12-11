// 10/12/2026: thung rac dung chung.
import { TrashService } from '@app/common-guard';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_ROLE_SCOPE,
  DataScope,
  DefaultRoleName,
  ERROR_CODES,
  EVENT_TYPES,
  PaginatedResponse,
  PaginationQueryDto,
  UserRolesChangedPayload,
  paginate,
  roleLevelFromScope,
  widestDataScope,
} from '@app/common-dto';
import { Role } from '../entities/role.entity';
import { Permission } from '../entities/permission.entity';
import { RolePermissionChangeLog } from '../entities/role-permission-change-log.entity';
import { User } from '../entities/user.entity';
import { OutboxService } from '../outbox/outbox.service';
import { CreateRoleDto, UpdateRoleDto } from './dto/create-role.dto';

/** 08/12/2026: vai tro kem so nguoi dang giu - man hinh Vai tro & Phan quyen hien "N nguoi". */
export type RoleWithUsage = Role & { userCount: number };

@Injectable()
export class RolesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Role) private readonly roleRepo: Repository<Role>,
    @InjectRepository(Permission) private readonly permissionRepo: Repository<Permission>,
    @InjectRepository(RolePermissionChangeLog)
    private readonly changeLogRepo: Repository<RolePermissionChangeLog>,
    // 08/12/2026: doi pham vi vai tro -> phat USER_ROLES_CHANGED cho nguoi dang giu (muc vai tro cua ml-service).
    private readonly outboxService?: OutboxService,
    // 10/12/2026: thung rac - xem trash/iam-trash.ts.
    private readonly trashService?: TrashService,
  ) {}

  /**
   * Seed vai tro mac dinh khi 1 to chuc dang ky moi. Dung trong transaction.
   * 08/12/2026: 4 vai tro (them Giam doc), kem pham vi du lieu va khoa he thong (system_key).
   */
  async seedDefaultRoles(
    manager: EntityManager,
    organizationId: string,
  ): Promise<Record<DefaultRoleName, Role>> {
    const allPermissions = await manager.find(Permission);
    const permissionByKey = new Map(allPermissions.map((p) => [p.key, p]));

    const result = {} as Record<DefaultRoleName, Role>;
    for (const roleName of Object.values(DefaultRoleName)) {
      const permissionKeys = DEFAULT_ROLE_PERMISSIONS[roleName];
      const permissions = permissionKeys
        .map((key) => permissionByKey.get(key))
        .filter((p): p is Permission => Boolean(p));
      const role = manager.create(Role, {
        organizationId,
        name: roleName,
        systemKey: roleName,
        dataScope: DEFAULT_ROLE_SCOPE[roleName],
        permissions,
      });
      result[roleName] = await manager.save(role);
    }
    return result;
  }

  findAllForOrg(organizationId: string): Promise<Role[]> {
    return this.roleRepo.find({ where: { organizationId } });
  }

  /** 08/12/2026: vai tro mac dinh truoc (theo thu tu DefaultRoleName), roi vai tro tu tao theo ten. */
  async findAllWithUsage(organizationId: string): Promise<RoleWithUsage[]> {
    const roles = await this.findAllForOrg(organizationId);
    const counts: { role_id: string; count: string }[] = roles.length
      ? await this.dataSource.query(
          `SELECT ur.role_id, COUNT(*)::text AS count FROM user_roles ur WHERE ur.role_id = ANY($1::uuid[]) GROUP BY ur.role_id`,
          [roles.map((r) => r.id)],
        )
      : [];
    const countById = new Map(counts.map((c) => [c.role_id, Number(c.count)]));
    const order = Object.values(DefaultRoleName) as string[];
    const rank = (r: Role) => (r.systemKey ? order.indexOf(r.systemKey) : order.length);
    return roles
      .map((r) => Object.assign(r, { userCount: countById.get(r.id) ?? 0 }))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'vi'));
  }

  findAllPermissions(): Promise<Permission[]> {
    return this.permissionRepo.find({ order: { key: 'ASC' } });
  }

  /** 08/12/2026: tao vai tro tuy chinh - ten khong trung (khong phan biet hoa thuong) trong to chuc. */
  async create(organizationId: string, dto: CreateRoleDto, callerId: string): Promise<Role> {
    const name = dto.name.trim();
    await this.assertNameFree(organizationId, name, null);
    const permissions = await this.resolvePermissions(dto.permissionKeys);
    return this.dataSource.transaction(async (manager) => {
      const role = await manager.save(
        manager.create(Role, {
          organizationId,
          name,
          description: dto.description?.trim() || null,
          dataScope: dto.dataScope,
          systemKey: null,
          permissions,
        }),
      );
      await manager.save(
        manager.create(RolePermissionChangeLog, {
          organizationId,
          roleId: role.id,
          roleName: role.name,
          actorId: callerId,
          previousPermissionKeys: [],
          newPermissionKeys: permissions.map((p) => p.key).sort(),
        }),
      );
      return role;
    });
  }

  /**
   * 08/12/2026: doi ten/mo ta/pham vi. Vai tro mac dinh: chi sua mo ta (ten va pham vi la khoa he thong).
   * Khong ai doi duoc vai tro minh dang giu (cung quy tac voi tap quyen).
   */
  async update(organizationId: string, roleId: string, dto: UpdateRoleDto, callerId: string): Promise<Role> {
    const role = await this.loadRoleOrThrow(organizationId, roleId);
    const renaming = dto.name !== undefined && dto.name.trim() !== role.name;
    const rescoping = dto.dataScope !== undefined && dto.dataScope !== role.dataScope;
    if (role.systemKey && (renaming || rescoping)) {
      throw new ForbiddenException({
        message: 'Vai tro mac dinh khong doi ten hoac pham vi duoc',
        errorCode: ERROR_CODES.SYSTEM_ROLE_LOCKED,
      });
    }
    if ((renaming || rescoping) && (await this.callerHoldsRole(callerId, role.id))) {
      throw new ForbiddenException({
        message: 'Khong the tu thay doi vai tro ban dang giu - hay nho 1 quan tri vien khac thuc hien',
        errorCode: ERROR_CODES.FORBIDDEN_SELF_ROLE_PERMISSION_CHANGE,
      });
    }
    if (renaming) await this.assertNameFree(organizationId, dto.name!.trim(), role.id);

    return this.dataSource.transaction(async (manager) => {
      if (renaming) role.name = dto.name!.trim();
      if (dto.description !== undefined) role.description = dto.description?.trim() || null;
      if (rescoping) role.dataScope = dto.dataScope!;
      const saved = await manager.save(role);
      if (rescoping) await this.emitRoleLevelChanges(manager, organizationId, role.id, callerId);
      return saved;
    });
  }

  /** 08/12/2026: xoa vai tro tu tao - chi khi khong con ai giu (tranh nguoi dung bi mat quyen am tham). */
  async remove(organizationId: string, roleId: string, actorId: string | null = null): Promise<void> {
    const role = await this.loadRoleOrThrow(organizationId, roleId);
    if (role.systemKey) {
      throw new ForbiddenException({ message: 'Khong xoa duoc vai tro mac dinh', errorCode: ERROR_CODES.SYSTEM_ROLE_LOCKED });
    }
    const [{ count }] = await this.dataSource.query(`SELECT COUNT(*)::int AS count FROM user_roles WHERE role_id = $1`, [role.id]);
    if (Number(count) > 0) {
      throw new ConflictException({
        message: `Con ${count} nguoi dang giu vai tro nay - hay doi vai tro cho ho truoc`,
        errorCode: ERROR_CODES.ROLE_IN_USE,
      });
    }
    // 10/12/2026: chup vai tro (kem danh sach quyen) vao thung rac roi moi xoa.
    await this.dataSource.transaction(async (manager) => {
      const { permissions, users: _users, ...row } = role;
      await this.trashService?.record(manager, { organizationId, entityType: 'role', entityId: role.id, title: role.name, snapshot: { role: row, permissionKeys: (permissions ?? []).map((permission) => permission.key) }, deletedBy: actorId });
      await manager.remove(role);
    });
  }

  /**
   * 22/09/2026: `callerId` la nguoi dang goi PATCH nay - can cho chan tu nang quyen + audit log.
   * 08/12/2026: kiem tra "dang giu vai tro" theo bang user_roles (truoc day so TEN vai tro trong JWT - nay
   * vai tro doi ten duoc nen ten khong con la dinh danh on dinh). Vai tro Quan tri vien luon giu MOI quyen
   * (PermissionsSeederService bo sung lai luc khoi dong) nen khoa luon tap quyen.
   */
  async updateRolePermissions(
    organizationId: string,
    roleId: string,
    permissionKeys: string[],
    callerId: string,
  ): Promise<Role> {
    // 22/07/2026: findOne() + kiem tra null (404 dung nghia) thay vi findOneOrFail() (500).
    const role = await this.loadRoleOrThrow(organizationId, roleId);
    if (role.systemKey === DefaultRoleName.ORG_ADMIN) {
      throw new ForbiddenException({
        message: 'Vai tro Quan tri vien luon co toan bo quyen, khong sua duoc',
        errorCode: ERROR_CODES.SYSTEM_ROLE_LOCKED,
      });
    }

    // 22/09/2026: chan tu nang quyen - nguoi goi khong duoc sua tap quyen cua CHINH vai tro ho dang giu.
    if (await this.callerHoldsRole(callerId, role.id)) {
      throw new ForbiddenException({
        message: 'Khong the tu thay doi quyen han cua chinh vai tro ban dang giu - hay nho 1 quan tri vien khac thuc hien',
        errorCode: ERROR_CODES.FORBIDDEN_SELF_ROLE_PERMISSION_CHANGE,
      });
    }

    // 25/07/2026: key khong ton tai -> 400 liet ke key sai (khong am tham bo qua).
    const permissions = await this.resolvePermissions(permissionKeys);

    // 22/09/2026: audit log CHI khi tap quyen thuc su doi, ghi cung transaction voi viec luu Role.
    const previousKeys = role.permissions.map((p) => p.key).sort();
    const newKeys = permissions.map((p) => p.key).sort();
    const hasChanged = previousKeys.length !== newKeys.length || previousKeys.some((k, i) => k !== newKeys[i]);

    role.permissions = permissions;

    return this.dataSource.transaction(async (manager) => {
      const updated = await manager.save(role);

      if (hasChanged) {
        await manager.save(
          manager.create(RolePermissionChangeLog, {
            organizationId,
            roleId: role.id,
            roleName: role.name,
            actorId: callerId,
            previousPermissionKeys: previousKeys,
            newPermissionKeys: newKeys,
          }),
        );
      }

      return updated;
    });
  }

  /** Nhat ky thay doi quyen han (RBAC audit log) - Quan tri > Vai tro & Phan quyen, PERMISSIONS.ROLE_MANAGE. */
  async findPermissionChangeLog(
    organizationId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<RolePermissionChangeLog>> {
    const [data, total] = await this.changeLogRepo.findAndCount({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return paginate(data, total, query.page, query.limit);
  }

  private async loadRoleOrThrow(organizationId: string, roleId: string): Promise<Role> {
    const role = await this.roleRepo.findOne({ where: { id: roleId, organizationId } });
    if (!role) throw new NotFoundException({ message: 'Khong tim thay vai tro', errorCode: ERROR_CODES.ROLE_NOT_FOUND });
    return role;
  }

  private async callerHoldsRole(callerId: string, roleId: string): Promise<boolean> {
    const rows: unknown[] = await this.dataSource.query(`SELECT 1 FROM user_roles WHERE user_id = $1 AND role_id = $2 LIMIT 1`, [
      callerId,
      roleId,
    ]);
    return rows.length > 0;
  }

  private async assertNameFree(organizationId: string, name: string, exceptRoleId: string | null): Promise<void> {
    const rows: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM roles WHERE organization_id = $1 AND lower(name) = lower($2)`,
      [organizationId, name],
    );
    if (rows.some((r) => r.id !== exceptRoleId)) {
      throw new ConflictException({ message: 'Ten vai tro da duoc dung', errorCode: ERROR_CODES.ROLE_NAME_TAKEN });
    }
  }

  private async resolvePermissions(permissionKeys: string[]): Promise<Permission[]> {
    const uniqueRequestedKeys = new Set(permissionKeys);
    if (uniqueRequestedKeys.size === 0) return [];
    const permissions = await this.permissionRepo.find({ where: { key: In([...uniqueRequestedKeys]) } });
    if (permissions.length !== uniqueRequestedKeys.size) {
      const resolvedKeys = new Set(permissions.map((p) => p.key));
      const invalidKeys = [...uniqueRequestedKeys].filter((key) => !resolvedKeys.has(key));
      throw new BadRequestException(`Permission key khong hop le: ${invalidKeys.join(', ')}`);
    }
    return permissions;
  }

  /** 08/12/2026: pham vi vai tro doi -> muc vai tro (ml-service) cua tung nguoi giu co the doi theo. */
  private async emitRoleLevelChanges(manager: EntityManager, organizationId: string, roleId: string, actorId: string): Promise<void> {
    if (!this.outboxService) return;
    const holders = await manager
      .createQueryBuilder(User, 'u')
      .innerJoin('u.roles', 'held', 'held.id = :roleId', { roleId })
      .leftJoinAndSelect('u.roles', 'r')
      .where('u.organizationId = :organizationId', { organizationId })
      .getMany();
    for (const user of holders) {
      const scope: DataScope = widestDataScope((user.roles ?? []).map((r) => r.dataScope));
      const payload: UserRolesChangedPayload = { userId: user.id, roleLevel: roleLevelFromScope(scope), actorId };
      await this.outboxService.record(manager, {
        eventType: EVENT_TYPES.USER_ROLES_CHANGED,
        organizationId,
        producer: 'iam-service',
        payload: payload as unknown as Record<string, unknown>,
      });
    }
  }
}
