import { Repository } from 'typeorm';
import { DepartmentManagersService } from './department-managers.service';
import { DepartmentManager } from './department-manager.entity';

/**
 * 23/09/2026: unit test DepartmentManagersService - read-model "phong ban nao dang do ai phu trach".
 * 10/12/2026: MongoDB -> PostgreSQL, mock Repository cua TypeORM.
 */
describe('DepartmentManagersService', () => {
  let service: DepartmentManagersService;
  let repo: { upsert: jest.Mock; find: jest.Mock };

  beforeEach(() => {
    repo = { upsert: jest.fn().mockResolvedValue(undefined), find: jest.fn() };
    service = new DepartmentManagersService(repo as unknown as Repository<DepartmentManager>);
  });

  it('setManager: upsert managerId theo cap (organizationId, departmentId), ke ca null khi go truong phong', async () => {
    await service.setManager('org-1', 'dept-1', 'user-1');
    await service.setManager('org-1', 'dept-1', null);

    expect(repo.upsert).toHaveBeenNthCalledWith(1, { organizationId: 'org-1', departmentId: 'dept-1', managerId: 'user-1' }, ['organizationId', 'departmentId']);
    expect(repo.upsert).toHaveBeenNthCalledWith(2, { organizationId: 'org-1', departmentId: 'dept-1', managerId: null }, ['organizationId', 'departmentId']);
  });

  it('listDepartmentIdsManagedBy: tra ve departmentId ma nguoi nay dang phu trach', async () => {
    repo.find.mockResolvedValue([{ departmentId: 'dept-1' }, { departmentId: 'dept-2' }]);

    await expect(service.listDepartmentIdsManagedBy('org-1', 'user-1')).resolves.toEqual(['dept-1', 'dept-2']);
    expect(repo.find).toHaveBeenCalledWith({ select: { departmentId: true }, where: { organizationId: 'org-1', managerId: 'user-1' } });
  });
});
