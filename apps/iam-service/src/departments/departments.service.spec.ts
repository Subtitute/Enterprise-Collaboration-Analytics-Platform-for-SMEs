import { NotFoundException } from '@nestjs/common';
import { EVENT_TYPES } from '@app/common-dto';
import { DepartmentsService } from './departments.service';

/**
 * 17/09/2026: unit test moi cho DepartmentsService - truoc day KHONG ton tai bat ky test nao cho
 * service nay. Them cung luc voi tinh nang Department.managerId (nguoi phu trach phong ban) de
 * bao ve 2 nhanh quan trong:
 *   1) create()/update() luu dung managerId khi id do la 1 user hop le trong CUNG to chuc.
 *   2) update() tu choi (404 USER_NOT_FOUND) khi managerId khong ung voi user nao trong DUNG to
 *      chuc - cung 1 loai lo hong "gan xuyen to chuc" ma UsersService.update() da chan cho
 *      departmentId (xem chu thich trong users.service.ts).
 *
 * 23/09/2026: boc lai theo dataSource.transaction()/outboxService.record() (mirror UsersModule -
 * xem users.service.spec.ts) - create()/update() gio phat outbox event
 * DEPARTMENT_MANAGER_CHANGED khi request THAT SU dong truong managerId, phuc vu pham vi hien thi
 * thong bao theo phong ban (Notification Service/Analytics Service).
 */
describe('DepartmentsService', () => {
  const ORG_ID = 'org-1';
  const OTHER_ORG_ID = 'org-2';
  const DEPARTMENT_ID = 'dept-1';
  const MANAGER_ID = 'user-1';
  const ACTOR_ID = 'actor-1';

  let departmentRepo: { findOne: jest.Mock; find?: jest.Mock };
  let userRepo: { findOne: jest.Mock };
  let outboxService: { record: jest.Mock };
  let managerMock: { create: jest.Mock; save: jest.Mock; findOneOrFail: jest.Mock };
  let dataSource: { transaction: jest.Mock };
  let service: DepartmentsService;

  beforeEach(() => {
    departmentRepo = { findOne: jest.fn() };
    userRepo = { findOne: jest.fn() };
    outboxService = { record: jest.fn().mockResolvedValue(undefined) };
    managerMock = {
      create: jest.fn((_entity, input) => input),
      save: jest.fn(async (entity) => entity),
      findOneOrFail: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn(async (cb: (manager: typeof managerMock) => unknown) => cb(managerMock)),
    };
    service = new DepartmentsService(departmentRepo as any, userRepo as any, dataSource as any, outboxService as any);
  });

  describe('create()', () => {
    it('tao phong ban thanh cong, luu dung managerId va phat DEPARTMENT_MANAGER_CHANGED khi id do la user hop le trong cung to chuc', async () => {
      userRepo.findOne.mockResolvedValue({ id: MANAGER_ID, organizationId: ORG_ID });

      const result = await service.create(ORG_ID, { name: 'Ky thuat', managerId: MANAGER_ID }, ACTOR_ID);

      expect(userRepo.findOne).toHaveBeenCalledWith({
        where: { id: MANAGER_ID, organizationId: ORG_ID },
      });
      expect(result).toEqual(
        expect.objectContaining({ organizationId: ORG_ID, name: 'Ky thuat', managerId: MANAGER_ID }),
      );
      expect(outboxService.record).toHaveBeenCalledTimes(1);
      expect(outboxService.record).toHaveBeenCalledWith(managerMock, {
        eventType: EVENT_TYPES.DEPARTMENT_MANAGER_CHANGED,
        organizationId: ORG_ID,
        producer: 'iam-service',
        payload: { departmentId: result.id, managerId: MANAGER_ID, actorId: ACTOR_ID, parentId: null },
      });
    });

    // 10/12/2026: van phat su kien (managerId null, kem parentId) de Notification Service biet cay phong ban.
    it('tao phong ban thanh cong voi managerId = null khi khong truyen truong nay, van phat event kem parentId', async () => {
      const result = await service.create(ORG_ID, { name: 'Ky thuat' }, ACTOR_ID);

      expect(userRepo.findOne).not.toHaveBeenCalled();
      expect(result).toEqual(
        expect.objectContaining({ organizationId: ORG_ID, name: 'Ky thuat', managerId: null }),
      );
      expect(outboxService.record).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ payload: expect.objectContaining({ managerId: null, parentId: null }) }));
    });

    it('tu choi (404) khi tao phong ban voi managerId khong thuoc to chuc dang thao tac', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.create(ORG_ID, { name: 'Ky thuat', managerId: MANAGER_ID }, ACTOR_ID),
      ).rejects.toThrow(NotFoundException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });

  describe('update()', () => {
    it('cap nhat thanh cong managerId va phat DEPARTMENT_MANAGER_CHANGED khi id do la user hop le trong cung to chuc', async () => {
      const department = { id: DEPARTMENT_ID, organizationId: ORG_ID, name: 'Ky thuat', managerId: null };
      departmentRepo.findOne.mockResolvedValue(department);
      managerMock.findOneOrFail.mockResolvedValue({ ...department });
      userRepo.findOne.mockResolvedValue({ id: MANAGER_ID, organizationId: ORG_ID });

      const result = await service.update(ORG_ID, DEPARTMENT_ID, { managerId: MANAGER_ID }, ACTOR_ID);

      expect(userRepo.findOne).toHaveBeenCalledWith({
        where: { id: MANAGER_ID, organizationId: ORG_ID },
      });
      expect(result.managerId).toBe(MANAGER_ID);
      expect(outboxService.record).toHaveBeenCalledTimes(1);
      expect(outboxService.record).toHaveBeenCalledWith(managerMock, {
        eventType: EVENT_TYPES.DEPARTMENT_MANAGER_CHANGED,
        organizationId: ORG_ID,
        producer: 'iam-service',
        payload: { departmentId: DEPARTMENT_ID, managerId: MANAGER_ID, actorId: ACTOR_ID, parentId: null },
      });
    });

    it('tu choi (404 USER_NOT_FOUND) khi cap nhat managerId khong ton tai/thuoc to chuc khac', async () => {
      const department = { id: DEPARTMENT_ID, organizationId: ORG_ID, name: 'Ky thuat', managerId: null };
      departmentRepo.findOne.mockResolvedValue(department);
      // managerId thuoc mot user co that nhung o TO CHUC KHAC - userRepo.findOne loc theo
      // organizationId nen tra ve null giong het truong hop id khong ton tai.
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.update(ORG_ID, DEPARTMENT_ID, { managerId: MANAGER_ID }, ACTOR_ID),
      ).rejects.toThrow(NotFoundException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('tu choi (404) khi phong ban khong ton tai/thuoc to chuc khac, KHONG tra cuu managerId', async () => {
      departmentRepo.findOne.mockResolvedValue(null);

      await expect(
        service.update(OTHER_ORG_ID, DEPARTMENT_ID, { managerId: MANAGER_ID }, ACTOR_ID),
      ).rejects.toThrow(NotFoundException);
      expect(userRepo.findOne).not.toHaveBeenCalled();
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('khong dung toi userRepo va khong phat event khi request khong dong truong managerId', async () => {
      const department = { id: DEPARTMENT_ID, organizationId: ORG_ID, name: 'Ky thuat', managerId: MANAGER_ID };
      departmentRepo.findOne.mockResolvedValue(department);
      managerMock.findOneOrFail.mockResolvedValue({ ...department });

      const result = await service.update(ORG_ID, DEPARTMENT_ID, { name: 'Cong nghe' }, ACTOR_ID);

      expect(userRepo.findOne).not.toHaveBeenCalled();
      expect(result).toEqual(expect.objectContaining({ name: 'Cong nghe', managerId: MANAGER_ID }));
      expect(outboxService.record).not.toHaveBeenCalled();
    });

    // 10/12/2026: doi phong cha cung phat su kien kem parentId moi (Notification Service cap nhat cay phong ban).
    it('doi phong cha: phat DEPARTMENT_MANAGER_CHANGED kem parentId moi', async () => {
      const PARENT_ID = '33333333-3333-4333-8333-333333333333';
      const department = { id: DEPARTMENT_ID, organizationId: ORG_ID, name: 'Ky thuat', managerId: MANAGER_ID, parentId: null };
      departmentRepo.findOne.mockResolvedValue(department);
      departmentRepo.find = jest.fn().mockResolvedValue([{ id: DEPARTMENT_ID, parentId: null }, { id: PARENT_ID, parentId: null }]);
      managerMock.findOneOrFail.mockResolvedValue({ ...department });

      await service.update(ORG_ID, DEPARTMENT_ID, { parentId: PARENT_ID }, ACTOR_ID);

      expect(outboxService.record).toHaveBeenCalledWith(
        managerMock,
        expect.objectContaining({ payload: { departmentId: DEPARTMENT_ID, managerId: MANAGER_ID, actorId: ACTOR_ID, parentId: PARENT_ID } }),
      );
    });
  });
});
