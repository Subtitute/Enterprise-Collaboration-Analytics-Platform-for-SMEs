import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import { isUUID } from 'class-validator';
import { ERROR_CODES, PaginatedResponse, ScopeSubject, paginate, resolveDataScope, scopeDepartmentIds } from '@app/common-dto';
// 10/12/2026: chuyen tu MongoDB sang PostgreSQL (TypeORM) - he thong chi con 1 loai CSDL.
import { Notification } from './notification.entity';
import { isPermanentDataError, isUniqueViolation } from '../common/pg-errors';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';
import { NotificationsGateway } from '../realtime/notifications.gateway';
import { NotificationDraft } from './interfaces/notification-draft.interface';
// 23/09/2026: pham vi hien thi thong bao theo cap do (Org Admin/Manager/Employee) - xem
// resolveVisibleUserIds() ben duoi.
import { OrgMembersService } from '../org-members/org-members.service';
import { DepartmentManagersService } from '../department-managers/department-managers.service';

/** Ket qua resolveVisibleUserIds() - null nghia la KHONG loc theo userId (xem toan bo to chuc). */
export type NotificationVisibilityScope = 'organization' | 'department' | 'self';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification) private readonly repo: Repository<Notification>,
    private readonly gateway: NotificationsGateway,
    private readonly orgMembersService: OrgMembersService,
    private readonly departmentManagersService: DepartmentManagersService,
  ) {}

  /**
   * Tao 1 notification tu 1 draft (da duoc suy ra boi event-notification-builder) va day
   * real-time toi client qua WebSocket (notification:new + notification:unread-count).
   *
   * Idempotent theo `eventId` (Technical_Spec.md muc 3.5, muc 4.1): OutboxPublisherJob phia
   * producer co the publish trung 1 su kien neu worker crash giua luc publish. Neu Postgres bao
   * vi pham unique (eventId, userId) - SQLSTATE 23505, truoc day ma 11000 cua Mongo - coi day la 1
   * no-op thanh cong - KHONG tao notification/day WS lan 2, KHONG rethrow.
   */
  async createFromEvent(
    organizationId: string,
    eventId: string,
    draft: NotificationDraft,
  ): Promise<Notification | null> {
    let created: Notification;
    try {
      created = await this.repo.save(this.repo.create({
        eventId,
        organizationId,
        userId: draft.userId,
        type: draft.type,
        title: draft.title,
        message: draft.message,
        payload: draft.payload ?? {},
      }));
    } catch (err) {
      if (isUniqueViolation(err)) {
        this.logger.debug(
          `Bo qua notification trung (eventId=${eventId}) - Outbox co the da publish lai cung 1 su kien.`,
        );
        return null;
      }
      // 22/07/2026: bo sung nhanh loi DU LIEU vinh vien (10/12/2026: loi Postgres sai dinh dang/thieu truong -
      // vd thieu truong bat buoc hoac sai kieu du lieu tren `draft`) - Technical_Spec.md muc 14
      // ("loi payload khong hop le bi bo qua va chi log lai"). Truoc fix nay CHI co nhanh
      // duplicate-key o tren duoc xu ly rieng, moi loi khac (ke ca loi khong the phuc hoi nay)
      // deu bi rethrow GIONG loi ha tang tam thoi, khien KafkaConsumerService.handleMessage()
      // rethrow tiep va kafkajs redeliver MAI MAI cung 1 message hong, wedge ca partition.
      if (isPermanentDataError(err)) {
        this.logger.error(
          `Bo qua notification LOI DU LIEU vinh vien (eventId=${eventId}, loai loi=${(err as Error).name}): ${(err as Error).message}`,
        );
        return null;
      }
      throw err;
    }

    this.gateway.emitNewNotification(draft.userId, created);
    const unreadCount = await this.countUnread(organizationId, draft.userId);
    this.gateway.emitUnreadCount(draft.userId, unreadCount);

    this.logger.debug(`Da tao notification ${created.id} cho user ${draft.userId} (type=${draft.type})`);
    return created;
  }

  /**
   * 23/09/2026: pham vi hien thi thong bao THEO CAP DO, thay vi luon co dinh "chi thong bao cua
   * chinh minh" nhu truoc day:
   *  - Org Admin (co PERMISSIONS.USER_MANAGE - quyen CHI Org Admin co, xem
   *    DEFAULT_ROLE_PERMISSIONS trong permission.enum.ts) -> ca to chuc, khong loc theo userId.
   *  - Manager dang phu trach >=1 phong ban (Department.managerId, dong bo qua
   *    DepartmentManagersService) -> thong bao cua CHINH HO + cua moi thanh vien active thuoc
   *    (cac) phong ban ho phu trach.
   *  - Con lai (Employee, hoac Manager khong phu trach phong ban nao) -> chi thong bao cua
   *    chinh minh (hanh vi cu, khong doi).
   * Tra ve ca `scope` de controller/frontend the hien ro rang dang xem pham vi nao (yeu cau ro
   * rang tu nguoi dung - tranh nguoi dung hieu nham "danh sach ngan" la thong bao bi thieu).
   *
   * 08/12/2026: pham vi lay tu VAI TRO (dataScope trong JWT) thay vi suy tu USER_MANAGE/"dang phu
   * trach phong ban". Pham vi phong ban = cac phong trong JWT (phong minh + phong quan ly + phong con)
   * gop voi phong dang phu trach theo read-model (cap nhat ngay khi doi truong phong, khong doi token moi).
   */
  private async resolveVisibleUserIds(
    organizationId: string,
    callerId: string,
    caller: ScopeSubject,
  ): Promise<{ userIds: string[] | null; scope: NotificationVisibilityScope }> {
    const scope = resolveDataScope(caller);
    if (scope === 'organization') return { userIds: null, scope };
    if (scope === 'self') return { userIds: [callerId], scope };

    const managedDepartmentIds = await this.departmentManagersService.listDepartmentIdsManagedBy(organizationId, callerId);
    const departmentIds = [...new Set([...scopeDepartmentIds(caller), ...managedDepartmentIds])];
    const memberIds = await this.orgMembersService.listActiveUserIdsInDepartments(organizationId, departmentIds);
    return { userIds: [...new Set([callerId, ...memberIds])], scope };
  }

  async findForUser(
    organizationId: string,
    callerId: string,
    caller: ScopeSubject,
    query: ListNotificationsQueryDto,
  ): Promise<PaginatedResponse<Notification> & { scope: NotificationVisibilityScope }> {
    const { userIds, scope } = await this.resolveVisibleUserIds(organizationId, callerId, caller);
    const where: FindOptionsWhere<Notification> = { organizationId };
    if (userIds !== null) where.userId = In(userIds);
    if (query.isRead !== undefined) {
      where.isRead = query.isRead;
    }
    if (query.type !== undefined) {
      // Ho tro loc theo tien to loai (vd 'leave_request' khop 'leave_request.approved', 'leave_request.rejected'...).
      // Escape \ % _ (ky tu dac biet cua LIKE, escape mac dinh cua Postgres la \).
      where.type = ILike(`${query.type.replace(/[\\%_]/g, '\\$&')}%`);
    }

    const [data, total] = await this.repo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });

    return { ...paginate(data, total, query.page, query.limit), scope };
  }

  async markAsRead(organizationId: string, userId: string, id: string): Promise<Notification> {
    if (!isUUID(id)) {
      throw new NotFoundException({ message: 'Khong tim thay thong bao', errorCode: ERROR_CODES.NOTIFICATION_NOT_FOUND });
    }

    const notification = await this.repo.findOne({ where: { id, organizationId, userId } });
    if (!notification) {
      throw new NotFoundException({ message: 'Khong tim thay thong bao', errorCode: ERROR_CODES.NOTIFICATION_NOT_FOUND });
    }

    if (!notification.isRead) {
      notification.isRead = true;
      await this.repo.save(notification);
      const unreadCount = await this.countUnread(organizationId, userId);
      this.gateway.emitUnreadCount(userId, unreadCount);
    }

    return notification;
  }

  async markAllAsRead(organizationId: string, userId: string): Promise<{ modifiedCount: number }> {
    const result = await this.repo.update({ organizationId, userId, isRead: false }, { isRead: true });

    this.gateway.emitUnreadCount(userId, 0);
    return { modifiedCount: result.affected ?? 0 };
  }

  private countUnread(organizationId: string, userId: string): Promise<number> {
    return this.repo.count({ where: { organizationId, userId, isRead: false } });
  }
}
