import { In, Repository } from 'typeorm';
import { OrgMembersService } from './org-members.service';
import { OrgMember } from './org-member.entity';

/**
 * 17/09/2026: unit test OrgMembersService - read-model thanh vien to chuc.
 * 10/12/2026: MongoDB -> PostgreSQL, mock Repository cua TypeORM. updateOne({upsert}) cua Mongo nay la
 * upsert(ON CONFLICT); truong undefined khong bi ghi de (giong $set chi tren truong co mat).
 */
describe('OrgMembersService', () => {
  let service: OrgMembersService;
  let repo: { upsert: jest.Mock; delete: jest.Mock; find: jest.Mock };
  const KEY = ['organizationId', 'userId'];

  beforeEach(() => {
    repo = { upsert: jest.fn().mockResolvedValue(undefined), delete: jest.fn().mockResolvedValue(undefined), find: jest.fn() };
    service = new OrgMembersService(repo as unknown as Repository<OrgMember>);
  });

  it('markActive: upsert isActive=true; departmentId chi ghi khi duoc truyen (ke ca null)', async () => {
    await service.markActive('org-1', 'user-1');
    await service.markActive('org-1', 'user-1', 'dept-1');
    await service.markActive('org-1', 'user-1', null);

    expect(repo.upsert).toHaveBeenNthCalledWith(1, { organizationId: 'org-1', userId: 'user-1', isActive: true, departmentId: undefined }, KEY);
    expect(repo.upsert).toHaveBeenNthCalledWith(2, { organizationId: 'org-1', userId: 'user-1', isActive: true, departmentId: 'dept-1' }, KEY);
    expect(repo.upsert).toHaveBeenNthCalledWith(3, { organizationId: 'org-1', userId: 'user-1', isActive: true, departmentId: null }, KEY);
  });

  it('markInactive / setDepartment: upsert dung truong theo cap (organizationId, userId)', async () => {
    await service.markInactive('org-1', 'user-1');
    await service.setDepartment('org-1', 'user-1', 'dept-2');

    expect(repo.upsert).toHaveBeenNthCalledWith(1, { organizationId: 'org-1', userId: 'user-1', isActive: false }, KEY);
    expect(repo.upsert).toHaveBeenNthCalledWith(2, { organizationId: 'org-1', userId: 'user-1', departmentId: 'dept-2' }, KEY);
  });

  it('remove: xoa han dong theo cap (organizationId, userId)', async () => {
    await service.remove('org-1', 'user-1');
    expect(repo.delete).toHaveBeenCalledWith({ organizationId: 'org-1', userId: 'user-1' });
  });

  it('listActiveUserIds: chi thanh vien active cua dung to chuc', async () => {
    repo.find.mockResolvedValue([{ userId: 'u1' }, { userId: 'u2' }]);
    await expect(service.listActiveUserIds('org-1')).resolves.toEqual(['u1', 'u2']);
    expect(repo.find).toHaveBeenCalledWith({ select: { userId: true }, where: { organizationId: 'org-1', isActive: true } });
  });

  it('listActiveUserIdsInDepartments: loc theo tap phong ban; danh sach rong thi khong truy van', async () => {
    repo.find.mockResolvedValue([{ userId: 'u1' }]);
    await expect(service.listActiveUserIdsInDepartments('org-1', ['d1', 'd2'])).resolves.toEqual(['u1']);
    expect(repo.find).toHaveBeenCalledWith({
      select: { userId: true },
      where: { organizationId: 'org-1', isActive: true, departmentId: In(['d1', 'd2']) },
    });

    repo.find.mockClear();
    await expect(service.listActiveUserIdsInDepartments('org-1', [])).resolves.toEqual([]);
    expect(repo.find).not.toHaveBeenCalled();
  });
});
