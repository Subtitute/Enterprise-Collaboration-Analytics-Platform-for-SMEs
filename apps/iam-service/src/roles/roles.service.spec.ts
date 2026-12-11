import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ERROR_CODES } from '@app/common-dto';
import { RolesService } from './roles.service';

/**
 * 25/07/2026: unit test moi cho RolesService.updateRolePermissions() - truoc day KHONG ton tai
 * bat ky test nao cho service nay (no debt tu vong review truoc, xem bao cao cuoi cung). Bao ve 2
 * nhanh quan trong:
 *   1) NotFoundException khi roleId sai/thuoc to chuc khac (Fix MINOR, review 22/07/2026 - doi tu
 *      findOneOrFail() sang findOne() + kiem tra null).
 *   2) BadRequestException moi khi 1+ permissionKeys khong resolve duoc thanh Permission nao trong
 *      DB, thay vi am tham bo qua nhu truoc (Fix MINOR, review 25/07/2026).
 *
 * 22/09/2026: bo sung 2 tinh nang moi (RBAC audit, theo de xuat cua Tien) - chan tu nang quyen +
 * ghi audit log. Constructor gio can them dataSourceMock/changeLogRepoMock (mirror pattern
 * leave-requests.service.spec.ts: transaction chi goi lai callback voi managerMock).
 */
describe('RolesService.updateRolePermissions()', () => {
  const ORG_ID = 'org-1';
  const ROLE_ID = 'role-1';
  const CALLER_ID = 'caller-1';

  let roleRepo: { findOne: jest.Mock; save: jest.Mock };
  let permissionRepo: { find: jest.Mock };
  let changeLogRepo: { findAndCount: jest.Mock };
  let managerMock: { save: jest.Mock; create: jest.Mock };
  let dataSourceMock: { transaction: jest.Mock; query: jest.Mock };
  let service: RolesService;

  beforeEach(() => {
    roleRepo = { findOne: jest.fn(), save: jest.fn() };
    permissionRepo = { find: jest.fn() };
    changeLogRepo = { findAndCount: jest.fn() };
    managerMock = {
      save: jest.fn().mockImplementation((entity) => Promise.resolve(entity)),
      create: jest.fn().mockImplementation((_entityClass: unknown, data: unknown) => data),
    };
    // 08/12/2026: query() - RolesService kiem tra "nguoi goi dang giu vai tro" theo bang user_roles (mac dinh: khong giu).
    dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)), query: jest.fn().mockResolvedValue([]) };
    service = new RolesService(dataSourceMock as any, roleRepo as any, permissionRepo as any, changeLogRepo as any);
  });

  it('tu choi (404) khi role khong ton tai hoac thuoc to chuc khac', async () => {
    roleRepo.findOne.mockResolvedValue(null);

    await expect(
      service.updateRolePermissions(ORG_ID, ROLE_ID, ['user:invite'], CALLER_ID),
    ).rejects.toThrow(NotFoundException);
    expect(permissionRepo.find).not.toHaveBeenCalled();
    expect(dataSourceMock.transaction).not.toHaveBeenCalled();
  });

  it('tu choi (403) khi nguoi goi tu sua quyen cua CHINH vai tro ho dang giu (chan tu nang quyen)', async () => {
    roleRepo.findOne.mockResolvedValue({ id: ROLE_ID, organizationId: ORG_ID, name: 'Manager', systemKey: 'Manager', permissions: [] });
    // 08/12/2026: nguoi goi dang giu vai tro nay (co dong trong user_roles).
    dataSourceMock.query.mockResolvedValue([{ '?column?': 1 }]);

    await expect(
      service.updateRolePermissions(ORG_ID, ROLE_ID, ['user:invite'], CALLER_ID),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.FORBIDDEN_SELF_ROLE_PERMISSION_CHANGE }),
    });
    await expect(
      service.updateRolePermissions(ORG_ID, ROLE_ID, ['user:invite'], CALLER_ID),
    ).rejects.toThrow(ForbiddenException);
    expect(permissionRepo.find).not.toHaveBeenCalled();
    expect(dataSourceMock.transaction).not.toHaveBeenCalled();
  });

  it('cho phep sua quyen cua 1 vai tro KHAC vai tro nguoi goi dang giu', async () => {
    const role = { id: ROLE_ID, organizationId: ORG_ID, name: 'Manager', permissions: [] };
    roleRepo.findOne.mockResolvedValue(role);
    permissionRepo.find.mockResolvedValue([{ id: 'p1', key: 'user:invite' }]);

    const result = await service.updateRolePermissions(
      ORG_ID,
      ROLE_ID,
      ['user:invite'],
      CALLER_ID, // nguoi goi khong giu vai tro Manager - duoc phep.
    );

    expect(result.permissions).toEqual([{ id: 'p1', key: 'user:invite' }]);
  });

  it('tu choi (400) va neu ro key khong hop le khi 1 permissionKey khong resolve duoc trong DB', async () => {
    roleRepo.findOne.mockResolvedValue({ id: ROLE_ID, organizationId: ORG_ID, name: 'Manager', permissions: [] });
    // Client gui 2 key, nhung DB chi tra ve 1 permission ton tai thuc su - key con lai sai chinh
    // ta/da bi xoa.
    permissionRepo.find.mockResolvedValue([{ id: 'p1', key: 'user:invite' }]);

    await expect(
      service.updateRolePermissions(ORG_ID, ROLE_ID, ['user:invite', 'user:khong-ton-tai'], CALLER_ID),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.updateRolePermissions(ORG_ID, ROLE_ID, ['user:invite', 'user:khong-ton-tai'], CALLER_ID),
    ).rejects.toThrow(/user:khong-ton-tai/);
    expect(dataSourceMock.transaction).not.toHaveBeenCalled();
  });

  it('KHONG bao loi gia khi client gui trung 1 permissionKey hop le nhieu lan (chi du thua, khong sai)', async () => {
    const role = { id: ROLE_ID, organizationId: ORG_ID, name: 'Manager', permissions: [] };
    roleRepo.findOne.mockResolvedValue(role);
    permissionRepo.find.mockResolvedValue([{ id: 'p1', key: 'user:invite' }]);

    const result = await service.updateRolePermissions(
      ORG_ID,
      ROLE_ID,
      ['user:invite', 'user:invite'],
      CALLER_ID,
    );

    expect(result.permissions).toEqual([{ id: 'p1', key: 'user:invite' }]);
  });

  it('cap nhat thanh cong khi moi permissionKeys deu resolve duoc, ghi 1 dong audit log trong CUNG transaction', async () => {
    const role = { id: ROLE_ID, organizationId: ORG_ID, name: 'Manager', permissions: [] };
    roleRepo.findOne.mockResolvedValue(role);
    const resolvedPermissions = [
      { id: 'p1', key: 'user:invite' },
      { id: 'p2', key: 'user:manage' },
    ];
    permissionRepo.find.mockResolvedValue(resolvedPermissions);

    const result = await service.updateRolePermissions(
      ORG_ID,
      ROLE_ID,
      ['user:invite', 'user:manage'],
      CALLER_ID,
    );

    expect(result.permissions).toEqual(resolvedPermissions);
    expect(managerMock.save).toHaveBeenCalledWith(expect.objectContaining({ permissions: resolvedPermissions }));
    expect(managerMock.save).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        roleId: ROLE_ID,
        roleName: 'Manager',
        actorId: CALLER_ID,
        previousPermissionKeys: [],
        newPermissionKeys: ['user:invite', 'user:manage'],
      }),
    );
  });

  it('KHONG ghi audit log neu tap quyen moi giong het tap quyen cu (PATCH lai dung hien trang, khong doi gi)', async () => {
    const role = {
      id: ROLE_ID,
      organizationId: ORG_ID,
      name: 'Manager',
      permissions: [{ id: 'p1', key: 'user:invite' }],
    };
    roleRepo.findOne.mockResolvedValue(role);
    permissionRepo.find.mockResolvedValue([{ id: 'p1', key: 'user:invite' }]);

    await service.updateRolePermissions(ORG_ID, ROLE_ID, ['user:invite'], CALLER_ID);

    // Chi 1 lan save (Role) - khong co lan save nao cho RolePermissionChangeLog.
    expect(managerMock.save).toHaveBeenCalledTimes(1);
  });

  it('08/12/2026: khoa tap quyen cua vai tro Quan tri vien (luon co toan bo quyen)', async () => {
    roleRepo.findOne.mockResolvedValue({ id: ROLE_ID, organizationId: ORG_ID, name: 'Org Admin', systemKey: 'Org Admin', permissions: [] });
    await expect(service.updateRolePermissions(ORG_ID, ROLE_ID, ['user:invite'], CALLER_ID)).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.SYSTEM_ROLE_LOCKED }),
    });
  });
});

/** 08/12/2026: vai tro tuy chinh - tao/doi ten/doi pham vi/xoa. */
describe('RolesService - vai tro tuy chinh', () => {
  const ORG_ID = 'org-1';
  const CALLER_ID = 'caller-1';
  let roleRepo: { findOne: jest.Mock; remove: jest.Mock };
  let permissionRepo: { find: jest.Mock };
  let managerMock: { save: jest.Mock; create: jest.Mock; createQueryBuilder: jest.Mock };
  let dataSourceMock: { transaction: jest.Mock; query: jest.Mock };
  let outbox: { record: jest.Mock };
  let service: RolesService;

  beforeEach(() => {
    roleRepo = { findOne: jest.fn(), remove: jest.fn() };
    permissionRepo = { find: jest.fn().mockResolvedValue([{ id: 'p1', key: 'warehouse:view' }]) };
    const holdersQb = {
      innerJoin: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([{ id: 'u1', roles: [{ dataScope: 'department' }] }]),
    };
    managerMock = {
      save: jest.fn().mockImplementation((entity) => Promise.resolve({ id: 'role-new', ...entity })),
      create: jest.fn().mockImplementation((_cls: unknown, data: unknown) => data),
      createQueryBuilder: jest.fn().mockReturnValue(holdersQb),
    };
    dataSourceMock = { transaction: jest.fn((cb: any) => cb(managerMock)), query: jest.fn().mockResolvedValue([]) };
    outbox = { record: jest.fn() };
    service = new RolesService(dataSourceMock as any, roleRepo as any, permissionRepo as any, {} as any, outbox as any);
  });

  it('tao vai tro moi voi pham vi va tap quyen, ghi audit log', async () => {
    const role = await service.create(ORG_ID, { name: ' Thu kho ', dataScope: 'department', permissionKeys: ['warehouse:view'] }, CALLER_ID);
    expect(role).toEqual(expect.objectContaining({ name: 'Thu kho', dataScope: 'department', systemKey: null }));
    expect(managerMock.save).toHaveBeenCalledWith(expect.objectContaining({ newPermissionKeys: ['warehouse:view'], actorId: CALLER_ID }));
  });

  it('tu choi ten trung (khong phan biet hoa thuong)', async () => {
    dataSourceMock.query.mockResolvedValueOnce([{ id: 'role-khac' }]);
    await expect(service.create(ORG_ID, { name: 'thu kho', dataScope: 'self', permissionKeys: [] }, CALLER_ID)).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.ROLE_NAME_TAKEN }),
    });
  });

  it('vai tro mac dinh khong doi ten/pham vi duoc, nhung sua mo ta duoc', async () => {
    roleRepo.findOne.mockResolvedValue({ id: 'r1', name: 'Manager', systemKey: 'Manager', dataScope: 'department', permissions: [] });
    await expect(service.update(ORG_ID, 'r1', { dataScope: 'organization' }, CALLER_ID)).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.SYSTEM_ROLE_LOCKED }),
    });
    const updated = await service.update(ORG_ID, 'r1', { description: 'Truong cac phong ban' }, CALLER_ID);
    expect(updated.description).toBe('Truong cac phong ban');
  });

  it('doi pham vi vai tro tu tao -> phat USER_ROLES_CHANGED cho nguoi dang giu', async () => {
    roleRepo.findOne.mockResolvedValue({ id: 'r2', name: 'Thu kho', systemKey: null, dataScope: 'self', permissions: [] });
    await service.update(ORG_ID, 'r2', { dataScope: 'department' }, CALLER_ID);
    expect(outbox.record).toHaveBeenCalledWith(
      managerMock,
      expect.objectContaining({ payload: expect.objectContaining({ userId: 'u1', roleLevel: 'MANAGER' }) }),
    );
  });

  it('khong xoa vai tro mac dinh hoac vai tro con nguoi giu', async () => {
    roleRepo.findOne.mockResolvedValue({ id: 'r1', name: 'Employee', systemKey: 'Employee', dataScope: 'self', permissions: [] });
    await expect(service.remove(ORG_ID, 'r1')).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.SYSTEM_ROLE_LOCKED }),
    });
    roleRepo.findOne.mockResolvedValue({ id: 'r2', name: 'Thu kho', systemKey: null, dataScope: 'self', permissions: [] });
    dataSourceMock.query.mockResolvedValueOnce([{ count: 2 }]);
    await expect(service.remove(ORG_ID, 'r2')).rejects.toMatchObject({
      response: expect.objectContaining({ errorCode: ERROR_CODES.ROLE_IN_USE }),
    });
    dataSourceMock.query.mockResolvedValueOnce([{ count: 0 }]);
    // 10/12/2026: xoa trong giao dich (chup vao thung rac truoc).
    (managerMock as Record<string, jest.Mock>).remove = jest.fn();
    await service.remove(ORG_ID, 'r2');
    expect((managerMock as Record<string, jest.Mock>).remove).toHaveBeenCalledWith(expect.objectContaining({ id: 'r2' }));
  });
});
