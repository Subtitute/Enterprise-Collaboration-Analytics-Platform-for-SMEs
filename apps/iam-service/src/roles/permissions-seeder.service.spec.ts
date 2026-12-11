// 24/10/2026: test moi cho PermissionsSeederService - ngoai viec seed permission toan cuc, luc khoi
// dong phai bo sung permission con thieu cho vai tro Org Admin cua MOI to chuc da ton tai (to chuc
// dang ky truoc khi permission moi ra doi), chi them phan thieu va khong dung toi Manager/Employee.
// 08/12/2026: them buoc dien system_key/pham vi cho vai tro cu va bo sung vai tro Giam doc.
import { PermissionsSeederService } from './permissions-seeder.service';
import { DefaultRoleName, PERMISSIONS } from '@app/common-dto';

describe('PermissionsSeederService', () => {
  const allKeys = Object.values(PERMISSIONS);
  const allPermissions = allKeys.map((key, i) => ({ id: `p${i}`, key }));

  function build(
    roles: Array<{ id: string; name: string; permissions: Array<{ id: string }> }>,
    orgsMissingDirector: Array<{ id: string }> = [],
  ) {
    const add = jest.fn().mockResolvedValue(undefined);
    const of = jest.fn().mockReturnValue({ add });
    const relation = jest.fn().mockReturnValue({ of });
    const permissionRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 'x' }), // moi permission da ton tai
      save: jest.fn(),
      create: jest.fn(),
      find: jest.fn().mockResolvedValue(allPermissions),
    };
    const query = jest.fn().mockImplementation(async (sql: string) => (sql.trim().startsWith('SELECT') ? orgsMissingDirector : []));
    const roleRepo = {
      find: jest.fn().mockResolvedValue(roles),
      createQueryBuilder: jest.fn().mockReturnValue({ relation }),
      manager: { query },
      save: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockImplementation((data: unknown) => data),
    };
    const service = new PermissionsSeederService(permissionRepo as never, roleRepo as never);
    return { service, roleRepo, of, add, query };
  }

  it('tim vai tro Quan tri vien theo system_key va them DUNG cac permission con thieu', async () => {
    const { service, roleRepo, of, add } = build([
      { id: 'old-org-admin', name: 'Org Admin', permissions: allPermissions.slice(0, allPermissions.length - 2) },
    ]);
    await service.onApplicationBootstrap();
    expect(roleRepo.find).toHaveBeenCalledWith({ where: { systemKey: 'Org Admin' } });
    expect(of).toHaveBeenCalledWith('old-org-admin');
    expect(add).toHaveBeenCalledWith(allPermissions.slice(-2).map((p) => p.id));
  });

  it('khong ghi gi khi Org Admin da du quyen (idempotent)', async () => {
    const { service, add } = build([{ id: 'full', name: 'Org Admin', permissions: allPermissions }]);
    await service.onApplicationBootstrap();
    expect(add).not.toHaveBeenCalled();
  });

  it('08/12/2026: dien system_key + pham vi theo ten cho 4 vai tro mac dinh, bo sung Giam doc cho to chuc thieu', async () => {
    const { service, roleRepo, query } = build([], [{ id: 'org-cu' }]);
    await service.onApplicationBootstrap();
    expect(query).toHaveBeenCalledWith(expect.stringContaining('UPDATE roles SET system_key'), ['Manager', 'department']);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('UPDATE roles SET system_key'), ['Org Admin', 'organization']);
    expect(roleRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-cu', systemKey: DefaultRoleName.DIRECTOR, dataScope: 'organization' }),
    );
    const saved = roleRepo.save.mock.calls[0][0] as { permissions: Array<{ key: string }> };
    expect(saved.permissions.map((p) => p.key)).not.toContain(PERMISSIONS.USER_MANAGE);
  });

  it('10/12/2026: quyen vua tao duoc cap cho vai tro mac dinh theo DEFAULT_ROLE_PERMISSIONS, quyen cu khong dung toi', async () => {
    const { service, roleRepo, of, add } = build([]);
    const approve = allPermissions.find((p) => p.key === PERMISSIONS.OFFBOARDING_APPROVE)!;
    const payroll = allPermissions.find((p) => p.key === PERMISSIONS.PAYROLL_MANAGE)!;
    const permissionRepo = (service as unknown as { permissionRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock } }).permissionRepo;
    permissionRepo.findOne.mockImplementation(async ({ where }: { where: { key: string } }) => (([approve.key, payroll.key] as string[]).includes(where.key) ? null : { id: 'x' }));
    roleRepo.find.mockImplementation(async ({ where }: { where: { systemKey: string } }) =>
      where.systemKey === DefaultRoleName.MANAGER ? [{ id: 'mgr', permissions: [] }] : where.systemKey === DefaultRoleName.DIRECTOR ? [{ id: 'dir', permissions: [] }] : [],
    );
    await service.onApplicationBootstrap();
    expect(of).toHaveBeenCalledWith('mgr');
    expect(add).toHaveBeenCalledWith([approve.id]);
    expect(of).toHaveBeenCalledWith('dir');
    expect(add).toHaveBeenCalledWith([approve.id, payroll.id].sort((a, b) => allPermissions.findIndex((p) => p.id === a) - allPermissions.findIndex((p) => p.id === b)));
  });
});
