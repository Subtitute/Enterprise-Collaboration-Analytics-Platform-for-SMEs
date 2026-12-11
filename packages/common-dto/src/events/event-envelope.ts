import { EventType } from './event-types';

/**
 * Schema su kien chuan cho toan bo Kafka event backbone.
 * Nguon: Technical_Spec.md muc 4.3 - Schema su kien chuan (JSON).
 *
 * `occurredAt` LUON la ISO-8601 UTC. Tang hien thi (Dashboard) tu quy doi sang GMT+7
 * (xem ClaudeRule.md muc 4 va Technical_Spec.md dau trang).
 */
export interface DomainEvent<TPayload = Record<string, unknown>> {
  eventId: string;
  eventType: EventType | string;
  occurredAt: string;
  organizationId: string;
  producer: string;
  payload: TPayload;
}

export interface TaskStatusChangedPayload {
  taskId: string;
  projectId: string;
  fromStatus: string;
  toStatus: string;
  actorId: string;
  /**
   * 22/09/2026: nguoi phu trach du an (Project.leadUserId) tai thoi diem phat event - dinh kem san
   * de Notification Service resolve nguoi nhan thong bao "Task chuyen sang Done" ma khong can tra
   * cuu xuyen DB cua Project-Task Service (database-per-service - xem event-notification-builder.ts).
   * `null` neu du an chua co nguoi phu trach.
   */
  leadUserId?: string | null;
}

export interface TaskCreatedPayload {
  taskId: string;
  projectId: string;
  title: string;
  actorId: string;
  /**
   * 24/09/2026: han hoan thanh (Task.dueDate) tai thoi diem TAO task - dinh kem san de Analytics
   * Service tinh "qua han" (fact_task_events.due_date) ma khong can goi HTTP xuyen service. GIOI
   * HAN DA BIET: chi phan anh dueDate luc tao, KHONG cap nhat neu doi han sau qua PATCH /tasks/:id
   * (PATCH thuong khong phat event rieng cho thay doi field, xem tasks.service.ts). `null` neu task
   * khong co han.
   */
  dueDate: string | null;
}

export interface TaskAssignedPayload {
  taskId: string;
  projectId: string;
  assigneeId: string;
  actorId: string;
}

export interface ProjectCreatedPayload {
  projectId: string;
  name: string;
  actorId: string;
  // 26/10/2026: nguoi phu trach chon ngay luc tao du an - Document Service can de cap quyen tai
  // lieu cua du an cho lead (read-model trong apps/document-service/src/project-scope). Optional de
  // cac consumer cu va su kien da nam trong Kafka truoc ngay nay van hop le.
  leadUserId?: string | null;
  // 26/10/2026: nguoi tao du an ("thuoc du an" = lead/thanh vien/nguoi tao) - optional, su kien cu dung actorId.
  createdByUserId?: string | null;
}

// 26/10/2026: 3 payload moi - tai lieu theo pham vi du an (xem EVENT_TYPES.PROJECT_MEMBER_ADDED).
// Moi su kien la 1 thay doi don le, ap dung idempotent theo thu tu partition (key = organizationId).
export interface ProjectMemberAddedPayload {
  projectId: string;
  userId: string;
  actorId: string;
}

export interface ProjectMemberRemovedPayload {
  projectId: string;
  userId: string;
  actorId: string;
}

/** `leadUserId: null` = du an vua bi go nguoi phu trach. */
export interface ProjectLeadChangedPayload {
  projectId: string;
  leadUserId: string | null;
  previousLeadUserId: string | null;
  actorId: string;
}

export interface ProjectCompletedPayload {
  projectId: string;
  actorId: string;
}

export interface TaskDeletedPayload {
  taskId: string;
  projectId: string;
  actorId: string;
}

export interface ProjectDeletedPayload {
  projectId: string;
  actorId: string;
}

export interface DocumentUploadedPayload {
  fileId: string;
  folderId: string | null;
  fileName: string;
  actorId: string;
}

export interface DocumentSharedPayload {
  fileId: string;
  sharedWithUserId: string;
  actorId: string;
}

export interface DocumentDeletedPayload {
  fileId: string;
  actorId: string;
}

// 23/09/2026: bo sung actorId (bang chinh userId - nguoi "gia nhap to chuc" la chu the cua hanh
// dong nay, du tu dang ky hay duoc moi) - cung ly do voi UserDepartmentChangedPayload.actorId:
// Analytics Service hien thi "Hoat dong gan day" dung ten thay vi "Mot thanh vien" khong ro danh
// tinh (xem RecentActivityFeed.tsx, actions.iam_user_registered).
export interface UserRegisteredPayload {
  userId: string;
  email: string;
  departmentId: string | null;
  actorId: string;
  // 26/10/2026: muc vai tro luc tao (Technical_Spec.md muc 27.4) - optional de su kien cu van hop le.
  roleLevel?: 'ORG_ADMIN' | 'MANAGER' | 'EMPLOYEE';
  // 04/11/2026: ngay vao lam 'YYYY-MM-DD' theo GMT+7 (tu User.createdAt) cho dim_user cua hrm-service
  // (tham nien, bang cong) - optional de su kien cu van hop le.
  joinedAt?: string;
}

// 26/10/2026: danh sach nhan vien & ho so (Technical_Spec.md muc 27.4) - CHI ten truong, khong co gia tri.
export interface UserProfileUpdatedPayload {
  userId: string;
  changedFields: string[];
  actorId: string;
}

/** 26/10/2026: `actorId: null` = resync tu dong luc iam-service khoi dong (mirror UserDepartmentChangedPayload). */
export interface UserRolesChangedPayload {
  userId: string;
  roleLevel: 'ORG_ADMIN' | 'MANAGER' | 'EMPLOYEE';
  actorId: string | null;
  // 26/10/2026: chi co trong ban resync luc khoi dong - trang thai hoat dong hien tai cho read-model
  // cua ml-service (tu lanh khi lo event deactivated/reactivated).
  isActive?: boolean;
}

/** 26/10/2026: xem EVENT_TYPES.USER_REACTIVATED. */
export interface UserReactivatedPayload {
  userId: string;
  actorId: string;
}

export interface OrganizationRegisteredPayload {
  organizationId: string;
  name: string;
  ownerUserId: string;
}

export interface UserDeactivatedPayload {
  userId: string;
  actorId: string;
}

/** 25/09/2026: xem chu thich EVENT_TYPES.USER_DELETED - phat khi UsersService.remove() xoa cung. */
export interface UserDeletedPayload {
  userId: string;
  actorId: string;
}

// 28/07/2026: payload cho EVENT_TYPES.USER_DEPARTMENT_CHANGED - xem ghi chu tai event-types.ts.
// `departmentId: null` nghia la user vua bi GO khoi phong ban (khong con thuoc phong ban nao).
// 23/09/2026: bo sung actorId (nguoi THUC HIEN thay doi, vd Org Admin goi PATCH /users/:id) - de
// Analytics Service hien thi dung "Hoat dong gan day" thay vi "Mot thanh vien" khong ro danh tinh
// (xem RecentActivityFeed.tsx). `null` danh cho truong hop THAT SU khong co actor con nguoi -
// UserDepartmentSyncService phat lai (resync) event nay TU DONG moi luc iam-service khoi dong,
// khong phai do 1 nguoi vua thao tac.
export interface UserDepartmentChangedPayload {
  userId: string;
  departmentId: string | null;
  actorId: string | null;
  // 04/11/2026: xem UserRegisteredPayload.joinedAt - dot resync luc khoi dong la nguon lap day cho user cu.
  joinedAt?: string;
}

// 23/09/2026: payload cho EVENT_TYPES.DEPARTMENT_MANAGER_CHANGED - xem ghi chu tai event-types.ts.
// actorId luon co gia tri (khac UserDepartmentChangedPayload o tren) - khong co buoc resync tu
// dong nao cho su kien nay, chi phat khi 1 Org Admin THAT SU tao/sua phong ban qua API.
export interface DepartmentManagerChangedPayload {
  departmentId: string;
  managerId: string | null;
  /** 11/12/2026: null = phat lai luc iam-service khoi dong (khong co nguoi thao tac). */
  actorId: string | null;
  /** 10/12/2026: phong cha (cay phong ban) - Notification Service do nguoc len tim Quan ly gan nhat. Vang mat = khong doi. */
  parentId?: string | null;
}

// 04/08/2026: CRM-lite Service (Technical_Spec.md muc 16).
export interface CustomerCreatedPayload {
  customerId: string;
  name: string;
  actorId: string;
}

export interface CustomerDeletedPayload {
  customerId: string;
  actorId: string;
}

export interface DealCreatedPayload {
  dealId: string;
  customerId: string;
  title: string;
  actorId: string;
  // 10/12/2026: quy trinh ban hang + gia tri, xac suat chot - analytics dung cho du bao doanh thu theo pipeline.
  pipelineId?: string;
  stageId?: string;
  value?: number;
  probability?: number;
  expectedCloseDate?: string | null;
}

/**
 * Notification Service phan ung dac biet khi `toStage === DealStage.WON` (thong bao thang deal) -
 * khong tach thanh event rieng DEAL_WON de tranh phinh to danh sach event type cho 1 truong hop cu
 * the cua stage-change chung (dung cach doc payload thay vi them event type moi, mirror tinh than
 * toi gian - ClaudeRule.md muc 8).
 */
export interface DealStageChangedPayload {
  dealId: string;
  customerId: string;
  fromStage: string;
  toStage: string;
  actorId: string;
  // 10/12/2026: accounting-service lap hoa don nhap khi deal WON - can ten va gia tri deal.
  title?: string;
  value?: number;
  // 10/12/2026: giai doan tu cau hinh. `toStage` van la gia tri cu (WON/LOST khi chot) de consumer cu khong doi.
  pipelineId?: string;
  fromStageId?: string | null;
  toStageId?: string;
  toStageName?: string;
  probability?: number;
  outcome?: 'OPEN' | 'WON' | 'LOST';
  expectedCloseDate?: string | null;
}

export interface DealDeletedPayload {
  dealId: string;
  customerId: string;
  actorId: string;
}

// 11/12/2026: trang thai sau khi sua deal (gui du ca truong khong doi) - ml-service cap nhat du bao pipeline.
export interface DealUpdatedPayload {
  dealId: string;
  customerId: string;
  actorId: string;
  title: string;
  value: number;
  expectedCloseDate: string | null;
}

// 05/08/2026: HRM-lite Service (Technical_Spec.md muc 17).
export interface AttendanceCheckedInPayload {
  attendanceId: string;
  userId: string;
  workDate: string;
}

export interface AttendanceCheckedOutPayload {
  attendanceId: string;
  userId: string;
  workDate: string;
}

export interface LeaveRequestCreatedPayload {
  leaveRequestId: string;
  userId: string;
  startDate: string;
  endDate: string;
  /** 10/12/2026: nghi nua ngay - ngay dau chi nghi chieu / ngay cuoi chi nghi sang. */
  startAfternoon?: boolean;
  endMorning?: boolean;
}

/** `actorId` la nguoi DUYET (approver), khac `userId` (nguoi xin nghi) - Notification Service can ca 2. */
export interface LeaveRequestApprovedPayload {
  leaveRequestId: string;
  userId: string;
  actorId: string;
}

export interface LeaveRequestRejectedPayload {
  leaveRequestId: string;
  userId: string;
  actorId: string;
}

/** 10/12/2026: nguoi nop tu huy don; `wasApproved` = don da duoc duyet truoc khi huy. */
export interface LeaveRequestCancelledPayload {
  leaveRequestId: string;
  userId: string;
  actorId: string;
  startDate: string;
  endDate: string;
  wasApproved: boolean;
}

/**
 * 15/09/2026: Lich cong ty (HRM-lite mo rong). `type` la CalendarEventType (04/11/2026:
 * HOLIDAY|EVENT|MAKEUP_WORKDAY) - khong import truc tiep enum de tranh vong lap phu thuoc trong file event schema thuan tuy nay
 * (mirror cach DealStageChangedPayload ben tren dung `string` cho `toStage`/`fromStage` thay vi
 * import DealStage).
 */
export interface CalendarEventCreatedPayload {
  calendarEventId: string;
  title: string;
  type: string;
  startDate: string;
  endDate: string;
  actorId: string;
}

export interface CalendarEventDeletedPayload {
  calendarEventId: string;
  title: string;
  actorId: string;
}

// 22/09/2026: giai trinh/duyet cham cong va tang ca (HRM-lite mo rong). `actorId` la nguoi DUYET
// (approver), khac `userId` (nguoi gui yeu cau) - mirror dung LeaveRequestApprovedPayload/
// LeaveRequestRejectedPayload o tren.
export interface AttendanceAdjustmentApprovedPayload {
  attendanceAdjustmentId: string;
  userId: string;
  actorId: string;
}

export interface AttendanceAdjustmentRejectedPayload {
  attendanceAdjustmentId: string;
  userId: string;
  actorId: string;
}

export interface OvertimeRequestApprovedPayload {
  overtimeRequestId: string;
  userId: string;
  actorId: string;
}

export interface OvertimeRequestRejectedPayload {
  overtimeRequestId: string;
  userId: string;
  actorId: string;
}

// 10/12/2026: phat luc tao yeu cau - nguoi nhan thong bao la Quan ly truc tiep cua `userId`.
export interface AttendanceAdjustmentCreatedPayload {
  attendanceAdjustmentId: string;
  userId: string;
  workDate: string;
}

export interface OvertimeRequestCreatedPayload {
  overtimeRequestId: string;
  userId: string;
  workDate: string;
  estimatedHours: number;
}

// 10/12/2026: tinh luong, hop dong lao dong, nghi viec (Technical_Spec.md muc 33).
/** 10/12/2026: tong ca ky luong theo tung thanh phan (cong tat ca phieu luong). */
export interface PayrollRunLockedPayload {
  runId: string;
  month: string;
  employees: number;
  components: Array<{ code: string; name: string; kind: 'EARNING' | 'DEDUCTION' | 'EMPLOYER' | 'INFO'; amount: number }>;
  actorId: string;
}

export interface PayslipIssuedPayload {
  payslipId: string;
  userId: string;
  month: string;
  actorId: string;
}

/** userId = nguoi nhan thong bao (nhan vien hoac nguoi lap hop dong); employeeUserId = chu hop dong. */
export interface ContractExpiringPayload {
  contractId: string;
  contractNumber: string;
  userId: string;
  employeeUserId: string;
  endDate: string;
  daysLeft: number;
}

export interface OffboardingDecidedPayload {
  offboardingId: string;
  userId: string;
  actorId: string;
  lastWorkingDate: string | null;
}

// 15/10/2026: Inventory Service (Danh muc san pham + Kho, Technical_Spec.md muc 22).
export interface ProductCreatedPayload {
  productId: string;
  categoryId: string;
  name: string;
  actorId: string;
}

export interface ProductDeletedPayload {
  productId: string;
  actorId: string;
}

/**
 * Su kien QUAN TRONG NHAT cua tinh nang nay - Analytics Service tieu thu de ghi vao hypertable
 * `fact_product_sales` (schema-bootstrap.ts), phuc vu phan tich xu huong thi truong (san pham ban
 * chay, doanh thu theo thoi gian/danh muc/khach hang). `unitPrice` la gia TAI THOI DIEM giao dich
 * (CustomerPurchase.unitPriceAtPurchase - snapshot, KHONG doc lai Product.unitPrice hien tai co
 * the da thay doi sau do) - dam bao bao cao lich su chinh xac du gia san pham thay doi theo thoi
 * gian. `customerId` thuoc database rieng cua CRM-lite Service - microservice khong dung FK xuyen
 * service/DB (mirror Deal.customerId).
 */
export interface CustomerPurchaseCreatedPayload {
  purchaseId: string;
  customerId: string;
  productId: string;
  categoryId: string;
  quantity: number;
  unitPrice: number;
  purchasedAt: string;
  actorId: string;
  // 10/12/2026: ten san pham in tren hoa don nhap do accounting-service lap.
  productName?: string;
}

export interface CustomerPurchaseDeletedPayload {
  purchaseId: string;
  productId: string;
  actorId: string;
}

/** 10/12/2026: khoi phuc 1 ban ghi tu thung rac (id giu nguyen). `entityId` la id ban ghi duoc khoi phuc. */
export interface EntityRestoredPayload {
  entityId: string;
  actorId: string;
  /** Id cac ban ghi con duoc khoi phuc kem (vd task cua du an, deal cua khach hang). */
  childIds?: string[];
  title?: string;
}

/** 10/12/2026: khoi phuc du an - kem truong du an va thanh vien de Document Service dung lai pham vi tai lieu. */
export interface ProjectRestoredPayload extends EntityRestoredPayload {
  projectId: string;
  leadUserId: string | null;
  memberIds: string[];
}

export interface TaskRestoredPayload extends EntityRestoredPayload {
  taskId: string;
  projectId: string;
}
