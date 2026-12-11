import { NotFoundException } from '@nestjs/common';
import { ILike, In, Repository } from 'typeorm';
import { NotificationsService } from './notifications.service';
import { Notification } from './notification.entity';
import { NotificationsGateway } from '../realtime/notifications.gateway';
import { NotificationDraft } from './interfaces/notification-draft.interface';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { OrgMembersService } from '../org-members/org-members.service';
import { DepartmentManagersService } from '../department-managers/department-managers.service';

/**
 * Unit test cho NotificationsService - tap trung vao 2 diem review 21/07/2026:
 *  1. `createFromEvent` phai idempotent theo `eventId` (Technical_Spec.md muc 3.5, muc 4.1).
 *  2. `findForUser` phai loc duoc theo `type` (GET /notifications?type=...), alongside `isRead`.
 * 10/12/2026: MongoDB -> PostgreSQL. Trung khoa la SQLSTATE 23505 (truoc day 11000), loi du lieu vinh vien la
 * 22P02/23502/... (truoc day ValidationError/CastError). Mock Repository cua TypeORM.
 */
describe('NotificationsService', () => {
  let service: NotificationsService;
  let repo: { create: jest.Mock; save: jest.Mock; findAndCount: jest.Mock; count: jest.Mock; findOne: jest.Mock; update: jest.Mock };
  let gatewayMock: { emitNewNotification: jest.Mock; emitUnreadCount: jest.Mock };
  let orgMembersServiceMock: { listActiveUserIdsInDepartments: jest.Mock };
  let departmentManagersServiceMock: { listDepartmentIdsManagedBy: jest.Mock };

  const draft: NotificationDraft = {
    userId: 'user-1',
    type: 'task.assigned',
    title: 'Bạn được giao công việc mới',
    message: 'Ban vua duoc giao 1 cong viec moi',
    payload: { taskId: 'task-1' },
  };
  const pgError = (code: string, message = 'pg error') => Object.assign(new Error(message), { code });
  const query = (extra: Partial<ListNotificationsQueryDto> = {}) => ({ page: 1, limit: 20, ...extra }) as ListNotificationsQueryDto;

  beforeEach(() => {
    repo = {
      create: jest.fn((v: unknown) => v),
      save: jest.fn(),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
      count: jest.fn().mockResolvedValue(0),
      findOne: jest.fn(),
      update: jest.fn(),
    };
    gatewayMock = { emitNewNotification: jest.fn(), emitUnreadCount: jest.fn() };
    orgMembersServiceMock = { listActiveUserIdsInDepartments: jest.fn().mockResolvedValue([]) };
    departmentManagersServiceMock = { listDepartmentIdsManagedBy: jest.fn().mockResolvedValue([]) };

    service = new NotificationsService(
      repo as unknown as Repository<Notification>,
      gatewayMock as unknown as NotificationsGateway,
      orgMembersServiceMock as unknown as OrgMembersService,
      departmentManagersServiceMock as unknown as DepartmentManagersService,
    );
  });

  describe('createFromEvent', () => {
    it('tao notification moi (gan eventId) va day WS', async () => {
      const created = { id: 'notif-1', ...draft };
      repo.save.mockResolvedValue(created);

      const result = await service.createFromEvent('org-1', 'evt-1', draft);

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ eventId: 'evt-1', organizationId: 'org-1', userId: 'user-1', type: 'task.assigned' }),
      );
      expect(gatewayMock.emitNewNotification).toHaveBeenCalledWith('user-1', created);
      expect(gatewayMock.emitUnreadCount).toHaveBeenCalledTimes(1);
      expect(result).toBe(created);
    });

    it('trung (eventId, userId) - SQLSTATE 23505 -> no-op thanh cong, khong day WS, khong rethrow', async () => {
      repo.save.mockRejectedValue(pgError('23505', 'duplicate key value violates unique constraint'));

      await expect(service.createFromEvent('org-1', 'evt-1', draft)).resolves.toBeNull();
      expect(gatewayMock.emitNewNotification).not.toHaveBeenCalled();
      expect(gatewayMock.emitUnreadCount).not.toHaveBeenCalled();
    });

    it('loi du lieu vinh vien (vd userId khong phai uuid - 22P02, thieu truong - 23502) -> bo qua, khong rethrow', async () => {
      repo.save.mockRejectedValueOnce(pgError('22P02', 'invalid input syntax for type uuid'));
      await expect(service.createFromEvent('org-1', 'evt-1', draft)).resolves.toBeNull();
      repo.save.mockRejectedValueOnce(pgError('23502', 'null value in column "title"'));
      await expect(service.createFromEvent('org-1', 'evt-2', draft)).resolves.toBeNull();
      expect(gatewayMock.emitNewNotification).not.toHaveBeenCalled();
    });

    it('rethrow loi KHAC (vd mat ket noi CSDL) de Kafka consumer retry duoc', async () => {
      repo.save.mockRejectedValue(new Error('Connection terminated unexpectedly'));

      await expect(service.createFromEvent('org-1', 'evt-1', draft)).rejects.toThrow('Connection terminated unexpectedly');
      expect(gatewayMock.emitNewNotification).not.toHaveBeenCalled();
    });
  });

  describe('findForUser', () => {
    it('loc theo tien to `type` (khong phan biet hoa/thuong, escape ky tu dac biet cua LIKE)', async () => {
      await service.findForUser('org-1', 'user-1', { dataScope: 'self' }, query({ type: 'task_ass%' }));

      expect(repo.findAndCount).toHaveBeenCalledWith({
        where: { organizationId: 'org-1', userId: In(['user-1']), type: ILike('task\\_ass\\%%') },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });

    it('khong them `type` khi khong truyen; ket hop `isRead`; phan trang dung', async () => {
      repo.findAndCount.mockResolvedValue([[{ id: 'n1' }], 41]);

      const result = await service.findForUser('org-1', 'user-1', { dataScope: 'self' }, query({ page: 3, isRead: false }));

      expect(repo.findAndCount).toHaveBeenCalledWith({
        where: { organizationId: 'org-1', userId: In(['user-1']), isRead: false },
        order: { createdAt: 'DESC' },
        skip: 40,
        take: 20,
      });
      expect(result).toMatchObject({ data: [{ id: 'n1' }], meta: { page: 3, limit: 20, total: 41 }, scope: 'self' });
    });
  });

  describe('resolveVisibleUserIds (qua findForUser)', () => {
    it('vai tro toan doanh nghiep - xem toan bo to chuc, KHONG loc theo userId', async () => {
      const result = await service.findForUser('org-1', 'admin-1', { dataScope: 'organization' }, query());

      expect(departmentManagersServiceMock.listDepartmentIdsManagedBy).not.toHaveBeenCalled();
      expect(repo.findAndCount.mock.calls[0][0].where).toEqual({ organizationId: 'org-1' });
      expect(result.scope).toBe('organization');
    });

    it('vai tro pham vi phong ban - cua chinh ho + thanh vien cac phong trong pham vi va phong dang phu trach', async () => {
      departmentManagersServiceMock.listDepartmentIdsManagedBy.mockResolvedValue(['dept-1', 'dept-2']);
      orgMembersServiceMock.listActiveUserIdsInDepartments.mockResolvedValue(['emp-1', 'emp-2']);

      const result = await service.findForUser(
        'org-1',
        'mgr-1',
        { dataScope: 'department', departmentId: 'dept-1', departmentIds: ['dept-1', 'dept-con'] },
        query(),
      );

      expect(orgMembersServiceMock.listActiveUserIdsInDepartments).toHaveBeenCalledWith('org-1', ['dept-1', 'dept-con', 'dept-2']);
      expect(repo.findAndCount.mock.calls[0][0].where).toEqual({ organizationId: 'org-1', userId: In(['mgr-1', 'emp-1', 'emp-2']) });
      expect(result.scope).toBe('department');
    });

    it('vai tro ca nhan (ke ca khi dang la truong phong) - chi thong bao cua chinh minh', async () => {
      departmentManagersServiceMock.listDepartmentIdsManagedBy.mockResolvedValue(['dept-1']);

      const result = await service.findForUser('org-1', 'emp-1', { dataScope: 'self', departmentId: 'dept-1' }, query());

      expect(repo.findAndCount.mock.calls[0][0].where).toEqual({ organizationId: 'org-1', userId: In(['emp-1']) });
      expect(result.scope).toBe('self');
    });
  });

  describe('markAsRead', () => {
    const validId = '6f1c2d3e-4a5b-4c6d-8e7f-90a1b2c3d4e5';

    it('id khong phai uuid -> NotFoundException, khong truy van', async () => {
      await expect(service.markAsRead('org-1', 'user-1', 'not-a-valid-id')).rejects.toThrow(NotFoundException);
      expect(repo.findOne).not.toHaveBeenCalled();
    });

    it('khong tim thay notification thuoc dung organization/user -> NotFoundException', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(service.markAsRead('org-1', 'user-1', validId)).rejects.toThrow(NotFoundException);
      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: validId, organizationId: 'org-1', userId: 'user-1' } });
    });

    it('da doc san -> no-op', async () => {
      const notification = { id: validId, isRead: true };
      repo.findOne.mockResolvedValue(notification);

      await expect(service.markAsRead('org-1', 'user-1', validId)).resolves.toBe(notification);
      expect(repo.save).not.toHaveBeenCalled();
      expect(gatewayMock.emitUnreadCount).not.toHaveBeenCalled();
    });

    it('chua doc -> danh dau da doc, luu va day so chua doc', async () => {
      const notification = { id: validId, isRead: false };
      repo.findOne.mockResolvedValue(notification);
      repo.count.mockResolvedValue(3);

      await service.markAsRead('org-1', 'user-1', validId);

      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ isRead: true }));
      expect(gatewayMock.emitUnreadCount).toHaveBeenCalledWith('user-1', 3);
    });
  });

  it('markAllAsRead: cap nhat moi thong bao chua doc va day emitUnreadCount(0)', async () => {
    repo.update.mockResolvedValue({ affected: 5 });

    await expect(service.markAllAsRead('org-1', 'user-1')).resolves.toEqual({ modifiedCount: 5 });
    expect(repo.update).toHaveBeenCalledWith({ organizationId: 'org-1', userId: 'user-1', isRead: false }, { isRead: true });
    expect(gatewayMock.emitUnreadCount).toHaveBeenCalledWith('user-1', 0);
  });
});
