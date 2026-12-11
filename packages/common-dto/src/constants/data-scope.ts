/**
 * 26/10/2026: Pham vi du lieu 3 cap dung chung cho moi service (Project/Task, CRM, HRM, IAM,
 * Analytics): 'organization' (toan doanh nghiep), 'department' (phong ban cua minh), 'self' (chi du
 * lieu cua chinh minh). Ham thuan (khong phu thuoc DB) de moi service goi giong nhau va unit test doc lap.
 *
 * 08/12/2026: pham vi chuyen tu "suy ra tu quyen" sang "gan vao vai tro". Moi vai tro (ke ca vai tro
 * doanh nghiep tu tao) chon 1 pham vi; IAM lay pham vi RONG NHAT trong cac vai tro cua nguoi dung va
 * ky vao JWT (dataScope), kem departmentIds = phong ban cua nguoi do + phong ban ho phu trach + moi
 * phong ban con (cay phong ban). Truoc ngay nay 'organization' = co quyen user:manage va 'department'
 * = co "quyen cap Manager" cua tung module, nen khong tach duoc Giam doc (xem toan cong ty) khoi Quan
 * tri he thong (quan ly tai khoan), va truong phong nao cung cung 1 bo quyen.
 */
export type DataScope = 'organization' | 'department' | 'self';

export const DATA_SCOPES: readonly DataScope[] = ['organization', 'department', 'self'];

const SCOPE_RANK: Record<DataScope, number> = { self: 0, department: 1, organization: 2 };

/** 08/12/2026: pham vi rong nhat trong danh sach (nguoi giu nhieu vai tro); rong -> 'self'. */
export function widestDataScope(scopes: readonly (DataScope | null | undefined)[]): DataScope {
  return scopes.reduce<DataScope>((best, s) => (s && SCOPE_RANK[s] > SCOPE_RANK[best] ? s : best), 'self');
}

export function isDataScope(value: unknown): value is DataScope {
  return typeof value === 'string' && (DATA_SCOPES as readonly string[]).includes(value);
}

/** 08/12/2026: thong tin pham vi cua nguoi goi, lay tu JWT/AuthContext. */
export interface ScopeSubject {
  dataScope?: DataScope | null;
  departmentIds?: readonly string[] | null;
  departmentId?: string | null;
}

/** 08/12/2026: cac phong ban nguoi goi duoc xem (ca phong con); token cu chi co departmentId. */
export function scopeDepartmentIds(subject: ScopeSubject): string[] {
  if (subject.departmentIds?.length) return [...subject.departmentIds];
  return subject.departmentId ? [subject.departmentId] : [];
}

/**
 * 08/12/2026: pham vi thuc te - vai tro pham vi 'department' ma nguoi do chua thuoc/phu trach phong ban
 * nao thi chi con du lieu cua chinh minh (khong co "phong ban cua minh" de mo rong).
 */
export function resolveDataScope(subject: ScopeSubject | null | undefined): DataScope {
  if (!subject) return 'self';
  if (subject.dataScope === 'organization') return 'organization';
  if (subject.dataScope === 'department' && scopeDepartmentIds(subject).length > 0) return 'department';
  return 'self';
}

export function hasOrganizationScope(subject: ScopeSubject | null | undefined): boolean {
  return resolveDataScope(subject) === 'organization';
}

/**
 * 26/10/2026: muc vai tro cua 1 user - dung de xac dinh "muc tieu hop le cua Manager" (chi Employee) o
 * iam-service va trong payload su kien cho ml-service.
 * 08/12/2026: suy tu pham vi cua vai tro (khong con suy tu TEN vai tro vi doanh nghiep tu dat ten).
 */
export type RoleLevel = 'ORG_ADMIN' | 'MANAGER' | 'EMPLOYEE';

export function roleLevelFromScope(scope: DataScope): RoleLevel {
  if (scope === 'organization') return 'ORG_ADMIN';
  if (scope === 'department') return 'MANAGER';
  return 'EMPLOYEE';
}

/**
 * 26/10/2026: chuan hoa so dien thoai Viet Nam (muc 27.10) - bo khoang trang/dau cham/gach/ngoac,
 * "+84"/"84" dau -> "0". Hop le: di dong ^0[35789]\d{8}$ hoac co dinh ^02\d{9}$. Tra ve null neu
 * khong hop le (chuoi rong do noi goi xu ly rieng = xoa so).
 */
export function normalizeVietnamesePhone(raw: string): string | null {
  let digits = raw.replace(/[\s.\-()]/g, '');
  if (digits.startsWith('+84')) digits = `0${digits.slice(3)}`;
  else if (/^84\d{9,10}$/.test(digits)) digits = `0${digits.slice(2)}`;
  return /^0[35789]\d{8}$/.test(digits) || /^02\d{9}$/.test(digits) ? digits : null;
}
