import { ForbiddenException } from '@nestjs/common';
import { DataSource, FindOperator, In } from 'typeorm';
import { AuthContext, DataScope, DomainEvent, ERROR_CODES, EVENT_TYPES, resolveDataScope, scopeDepartmentIds } from '@app/common-dto';
import { DimUser } from '../entities/dim-user.entity';
import { DimDepartment } from '../entities/dim-department.entity';

/**
 * 26/10/2026: logic thuan cua read-model dim_user (tach khoi KafkaJS de unit test doc lap) - xem
 * DimUser va UserDirectoryConsumer. Moi su kien IAM duoc ap dung theo kieu "gia tri moi nhat thang"
 * (upsert theo userId) nen phat lai bao nhieu lan cung an toan - IAM Service tu phat lai
 * USER_DEPARTMENT_CHANGED cho MOI user moi lan khoi dong (UserDepartmentSyncService), chinh co che
 * tu lanh (self-heal) cua bang nay neu tung lech pha.
 *
 * DO TRE (chap nhan duoc o quy mo do an): doi phong ban ben IAM chi phan anh vao day sau khi
 * outbox -> Kafka -> consumer xu ly (vai giay); ban ghi thuoc phong ban cu se hien voi Manager cu
 * cho toi luc do.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asUuid(value: unknown): string | null {
  return typeof value === 'string' && UUID_RE.test(value) ? value : null;
}

// 04/11/2026: chi nhan ngay co that dang 'YYYY-MM-DD' - gia tri hong se lam cau upsert loi va consumer lap lai mai.
function asDateString(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
}

/**
 * 04/11/2026: trang thai hoat dong mang theo su kien, null neu su kien khong noi gi ve trang thai.
 * USER_ROLES_CHANGED chi co isActive trong dot phat lai luc IAM khoi dong - nguon lap day cho user da bi vo
 * hieu hoa tu truoc khi co cot nay (su kien USER_DEACTIVATED cu da qua offset, consumer khong doc lai).
 */
function activeFlagOf(eventType: string, payload: Record<string, unknown>): boolean | null {
  if (eventType === EVENT_TYPES.USER_DEACTIVATED) return false;
  if (eventType === EVENT_TYPES.USER_REACTIVATED) return true;
  if (eventType === EVENT_TYPES.USER_ROLES_CHANGED && typeof payload.isActive === 'boolean') return payload.isActive;
  return null;
}

/** Tra ve true neu su kien thuoc nhom duoc ap dung (de test/ghi log), false neu bo qua. */
export async function applyDirectoryEvent(dataSource: DataSource, event: DomainEvent): Promise<boolean> {
  const payload = (event?.payload ?? {}) as Record<string, unknown>;
  // 11/12/2026: cay phong ban (phong con ke thua lich lam viec cua phong cha) - su kien IAM mang parentId; su kien cu
  // khong co parentId thi giu gia tri da co.
  if (event?.eventType === EVENT_TYPES.DEPARTMENT_MANAGER_CHANGED) {
    const departmentId = asUuid(payload.departmentId);
    const organizationId = asUuid(event.organizationId);
    if (!departmentId || !organizationId) return false;
    const parentId = 'parentId' in payload ? asUuid(payload.parentId) : undefined;
    await dataSource.getRepository(DimDepartment).upsert({ departmentId, organizationId, ...(parentId !== undefined ? { parentId } : {}) }, ['departmentId']);
    return true;
  }
  const userId = asUuid(payload.userId);
  const organizationId = asUuid(event?.organizationId);
  if (!userId || !organizationId) return false;

  const repo = dataSource.getRepository(DimUser);
  if (event.eventType === EVENT_TYPES.USER_REGISTERED || event.eventType === EVENT_TYPES.USER_DEPARTMENT_CHANGED) {
    // 04/11/2026: chi ghi joinedAt khi su kien co gia tri - upsert bo qua cot undefined nen gia tri cu duoc giu.
    const joinedAt = asDateString(payload.joinedAt);
    await repo.upsert(
      { userId, organizationId, departmentId: asUuid(payload.departmentId), updatedAt: new Date(), ...(joinedAt ? { joinedAt } : {}) },
      ['userId'],
    );
    return true;
  }
  if (event.eventType === EVENT_TYPES.USER_DELETED) {
    await repo.delete({ userId, organizationId });
    return true;
  }
  const isActive = activeFlagOf(event.eventType, payload);
  if (isActive !== null) {
    await repo.update({ userId, organizationId }, { isActive, updatedAt: new Date() });
    return true;
  }
  return false;
}

/** Parse 1 message Kafka tho; JSON hong bi bo qua (khong rethrow - retry cung message khong bao gio thanh cong). */
export async function handleDirectoryMessage(dataSource: DataSource, raw: Buffer | null): Promise<boolean> {
  if (!raw) return false;
  let event: DomainEvent;
  try {
    event = JSON.parse(raw.toString()) as DomainEvent;
  } catch {
    return false;
  }
  return applyDirectoryEvent(dataSource, event);
}

/**
 * Ngu canh nguoi goi cho pham vi xem (lay tu JWT qua AuthContext).
 * 08/12/2026: pham vi gan vao VAI TRO (dataScope) kem danh sach phong ban trong pham vi (departmentIds =
 * phong cua minh + phong minh quan ly + cac phong con) - bo cach suy pham vi tu 1 quyen rieng cua module.
 */
export interface ScopeCaller {
  userId: string;
  permissions: string[];
  departmentId: string | null;
  dataScope?: DataScope;
  departmentIds?: string[];
}

export function toScopeCaller(ctx: AuthContext): ScopeCaller {
  return {
    userId: ctx.userId,
    permissions: ctx.permissions ?? [],
    departmentId: ctx.departmentId ?? null,
    dataScope: ctx.dataScope,
    departmentIds: ctx.departmentIds ?? [],
  };
}

/** Danh sach userId HIEN dang thuoc cac phong ban cho truoc - dung cho pham vi 'department'. */
export async function listDepartmentUserIds(
  dataSource: DataSource,
  organizationId: string,
  departmentIds: string[],
): Promise<string[]> {
  if (departmentIds.length === 0) return [];
  const rows = await dataSource
    .getRepository(DimUser)
    .find({ where: { organizationId, departmentId: In(departmentIds) }, select: ['userId'] });
  return rows.map((row) => row.userId);
}

/**
 * Tap nguoi dung "dai dien" cho pham vi xem cua nguoi goi (resolveDataScope, @app/common-dto):
 * null = khong gioi han (toan doanh nghiep); [userId] = chi chinh minh; [userId + thanh vien cac phong
 * trong pham vi] = pham vi phong ban. 08/12/2026: nhan thang ScopeCaller, pham vi lay tu vai tro.
 */
export async function resolveScopeUserIds(
  dataSource: DataSource,
  organizationId: string,
  caller: ScopeCaller,
): Promise<string[] | null> {
  const scope = resolveDataScope(caller);
  if (scope === 'organization') return null;
  if (scope === 'self') return [caller.userId];
  const members = await listDepartmentUserIds(dataSource, organizationId, scopeDepartmentIds(caller));
  return Array.from(new Set([caller.userId, ...members]));
}

/**
 * 26/10/2026: ap pham vi xem vao bo loc `userId` cua danh sach HRM - tra ve gia tri cho
 * `where.userId` (undefined = khong loc), hoac `false` neu nguoi goi tu loc 1 userId NGOAI pham vi
 * (tra danh sach rong thay vi am tham bo qua bo loc, mirror TasksService.findAll()).
 */
// 08/12/2026: bo tham so "quyen cap Manager cua module" - pham vi lay tu vai tro cua nguoi goi.
export async function scopeUserFilter(
  dataSource: DataSource,
  organizationId: string,
  caller: ScopeCaller | undefined,
  requestedUserId?: string,
): Promise<string | FindOperator<string> | undefined | false> {
  const ids = caller ? await resolveScopeUserIds(dataSource, organizationId, caller) : null;
  if (!ids) return requestedUserId;
  if (requestedUserId) return ids.includes(requestedUserId) ? requestedUserId : false;
  return In(ids);
}

/**
 * 26/10/2026: quyen QUYET DINH (duyet/tu choi) 1 don cua `targetUserId` - Org Admin: moi don (ke ca
 * cua chinh minh, vi khong co cap nao cao hon de duyet); Manager: CHI don cua thanh vien phong ban
 * minh va KHONG BAO GIO don cua chinh minh (khong tu duyet) - don cua Manager do Org Admin duyet.
 */
export async function assertCanDecide(
  dataSource: DataSource,
  organizationId: string,
  caller: ScopeCaller | undefined,
  targetUserId: string,
): Promise<void> {
  if (!caller) return;
  // 08/12/2026: pham vi theo vai tro; truong phong duyet duoc ca don cua phong con.
  const scope = resolveDataScope(caller);
  if (scope === 'organization') return;
  if (targetUserId === caller.userId) {
    throw new ForbiddenException({ message: 'Bạn không thể tự duyệt yêu cầu của chính mình', errorCode: ERROR_CODES.SELF_APPROVAL_FORBIDDEN });
  }
  const members = scope === 'department' ? await listDepartmentUserIds(dataSource, organizationId, scopeDepartmentIds(caller)) : [];
  if (!members.includes(targetUserId)) {
    throw new ForbiddenException({
      message: 'Yêu cầu này thuộc nhân viên ngoài phòng ban của bạn',
      errorCode: ERROR_CODES.DEPARTMENT_SCOPE_FORBIDDEN,
    });
  }
}
