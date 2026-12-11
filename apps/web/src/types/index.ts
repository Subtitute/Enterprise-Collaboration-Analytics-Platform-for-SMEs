// Kieu du lieu dung chung, phan anh "Backend contract" (Technical_Spec.md muc 6-7).
// Cac endpoint Analytics tra ve truong id "tho" (projectId, actorId...) va co the co them
// truong tuy service - vi vay nhieu kieu duoi day duoc khai bao "mo" ([key: string]: unknown)
// de UI khong vo (crash) neu backend dat ten truong khac di chut it; cac component doc du
// lieu qua ham trich xuat phong thu (an toan voi undefined) thay vi truy cap truc tiep.

// 08/12/2026: pham vi du lieu gan vao vai tro (toan doanh nghiep / phong ban gom phong con / ca nhan).
export type DataScope = 'organization' | 'department' | 'self';

export interface Role {
  id: string;
  name: string;
  // 08/12/2026: vai tro tu tao - systemKey null = vai tro tuy chinh cua doanh nghiep (sua/xoa duoc).
  systemKey?: string | null;
  dataScope?: DataScope;
  description?: string | null;
  userCount?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  organizationId: string;
  organizationName?: string;
  departmentId: string | null;
  roles: Role[];
  // 16/09/2026: "Super Admin" (tinh nang moi) - true CHI VOI tai khoan quan tri nen tang. Dung de
  // dieu huong dung khu vuc (/platform-admin thay vi /dashboard, xem ProtectedRoute.tsx).
  isSuperAdmin: boolean;
  // 08/12/2026: pham vi rong nhat trong cac vai tro + chuc danh.
  dataScope?: DataScope;
  jobTitle?: string | null;
}

export interface Organization {
  id: string;
  name: string;
  taxCode?: string | null;
}

// 16/09/2026: "Super Admin" (tinh nang moi) - to chuc (tenant) nhin tu goc do quan tri nen tang,
// KHAC voi `Organization` o tren (thong tin toi thieu 1 user tu doc ve chinh to chuc cua ho).
export interface PlatformOrganization {
  id: string;
  name: string;
  taxCode: string | null;
  isActive: boolean;
  userCount: number;
  createdAt: string;
}

export interface PlatformStats {
  totalOrganizations: number;
  activeOrganizations: number;
  totalUsers: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorShape {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp: string;
  path: string;
  // 20/08/2026: field CONG THEM cho rollout i18n (xem
  // packages/common-dto/src/dto/error-response.dto.ts va lib/api-client.ts extractErrorMessage).
  errorCode?: string;
  errorParams?: Record<string, string | number>;
  details?: { code: string; params?: Record<string, string | number> }[];
  // 22/08/2026: field CONG THEM (xem packages/common-dto/src/constants/correlation-id.constant.ts)
  // - chua dung o UI, chi khai bao de khop kieu voi backend; xem Technical_Spec.md ve tracing.
  correlationId?: string;
}

/** Nguoi dung tra ve tu IAM Service (GET /users), khac voi AuthUser (ngu canh JWT da giai ma). */
export interface User {
  id: string;
  email: string;
  fullName: string;
  departmentId?: string | null;
  departmentName?: string;
  roles?: Role[];
  isActive?: boolean;
  createdAt?: string;
  // 26/10/2026: ho so that (Technical_Spec.md muc 27.6) - avatarUrl co o MOI DTO; phoneNumber/
  // employeeCode/roleLevel CHI co trong ho so day du (GET /users/directory, GET /users/:id trong pham vi).
  avatarUrl?: string | null;
  phoneNumber?: string | null;
  employeeCode?: string | null;
  roleLevel?: 'ORG_ADMIN' | 'MANAGER' | 'EMPLOYEE';
  // 08/12/2026: chuc danh (vd "Ke toan truong") - doc lap voi vai tro phan quyen.
  jobTitle?: string | null;
}

/** 26/10/2026: trang thai anh nhan dien + dong y (ml-service, Technical_Spec.md muc 27.8). */
export type FaceStatus = 'NONE' | 'ACTIVE' | 'PENDING_CONSENT' | 'WITHDRAWN';

export interface FaceEnrollmentStatus {
  userId?: string;
  status: FaceStatus;
  enrolled: boolean;
  enrolledAt: string | null;
  source: string | null;
  enrolledBy: string | null;
  hasPhoto: boolean;
  pending: { source: string; actorId: string; createdAt: string; expiresAt: string } | null;
  consentAction: string | null;
  consentAt: string | null;
  warnings?: string[];
}

export interface FaceInspectResult {
  ok: boolean;
  errorCode: string | null;
  warnings: string[];
  faceCount: number;
  faceHeight: number;
  sharpness: number;
  duplicateUserId: string | null;
}

export interface Department {
  id: string;
  name: string;
  description?: string | null;
  organizationId?: string;
  memberCount?: number;
  // 17/09/2026: "Truong phong" that (Department.managerId, backend) - thay cho kieu doan cu o
  // DepartmentsPage.tsx (quet role name chua "lead/manager/admin", co the doan sai).
  managerId?: string | null;
  // 08/12/2026: cay phong ban (Khoi -> Phong -> To) - null = cap cao nhat.
  parentId?: string | null;
}

export interface Permission {
  key: string;
  description?: string;
  group?: string;
}

export interface RoleWithPermissions extends Role {
  permissionKeys: string[];
}

export type TaskStatus = 'TODO' | 'DOING' | 'DONE';

export const TASK_STATUSES: TaskStatus[] = ['TODO', 'DOING', 'DONE'];

// 20/08/2026: TASK_STATUS_LABEL_VI (map tinh, chi tieng Viet) da bo - rollout i18n, dung
// t('projects:enums.taskStatus.'+status) qua useTranslation() thay the (xem
// apps/web/src/i18n/locales/{vi,en,ja}/projects.json).

export type ProjectStatus = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED' | string;

export type ProjectPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface Project {
  id: string;
  organizationId?: string;
  name: string;
  description?: string | null;
  status: ProjectStatus;
  progress?: number;
  /** % hoan thanh do Project-Task Service tinh san (Dieu chinh 21/07/2026) - uu tien dung
   *  truong nay thay vi tu tinh tu danh sach task khi co san. */
  completionRate?: number;
  /** So thanh vien dang tham gia du an (Dieu chinh 21/07/2026). */
  memberCount?: number;
  /** 26/08/2026 (fix code review, loi MAJOR - Fix 3): truong that tu server (project.entity.ts,
   *  project-task-service) - truoc do "do uu tien"/"nguoi phu trach" chi duoc luu rieng trong
   *  localStorage['ec_projects_metadata'] cua tung trinh duyet (khong dong bo giua nguoi dung/thiet
   *  bi). Optional vi cac ban ghi Project tra ve tu endpoint cu/mock co the chua co 2 truong nay. */
  priority?: ProjectPriority;
  leadUserId?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAssignee {
  userId: string;
  fullName?: string;
  email?: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
  dueDate?: string | null;
  assignees?: TaskAssignee[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  authorName?: string;
  content: string;
  createdAt: string;
}

/** GET /tasks/:id/status-history - lich su doi trang thai cua 1 task, sap xep tu cu -> moi. */
export interface TaskStatusHistoryEntry {
  fromStatus: TaskStatus | string | null;
  toStatus: TaskStatus | string;
  actorId: string | null;
  changedAt: string;
}

// 28/07/2026: bo sung visibility/createdByUserId - Folder tra ve tu GET /folders gio da co 2
// truong nay (tinh nang kiem soat truy cap thu muc theo cap do to chuc/han che), dung de: (a)
// FolderGrid hien icon khoa cho thu muc 'restricted', (b) so sanh createdByUserId voi id nguoi
// dung dang dang nhap (useAuthStore) de quyet dinh ai duoc doi visibility/quan ly chia se thu muc.
export interface Folder {
  id: string;
  name: string;
  parentId?: string | null;
  visibility: 'organization' | 'restricted';
  createdByUserId: string;
  // 26/10/2026: du an cua thu muc cap goc (tai lieu theo pham vi du an) - null = toan cong ty.
  projectId?: string | null;
  // 26/10/2026: backend tinh san - nguoi goi GHI duoc vao thu muc (cay toan cong ty chi Org Admin).
  canWrite?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface FileItem {
  id: string;
  name: string;
  folderId: string | null;
  size?: number;
  mimeType?: string;
  version?: number;
  uploadedByName?: string;
  uploadedBy?: string;
  versions?: FileVersion[];
  // 26/10/2026: backend tinh san - quyen GHI cua chinh tep (quyen ghi thu muc hoac FileShare EDIT truc tiep).
  canWrite?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FileShare {
  id: string;
  fileId: string;
  sharedWithUserId: string;
  permission: 'VIEW' | 'EDIT' | string;
}

// 28/07/2026: kieu du lieu cho FolderShare - khop CHINH XAC voi response cua GET/POST
// /folders/:id/shares (backend contract tinh nang kiem soat truy cap thu muc theo cap do). Chi 1
// trong 2 truong sharedWithUserId/sharedWithDepartmentId co gia tri (truong con lai la null) -
// khac FileShare o tren (chi ho tro chia se theo tung nguoi dung).
export interface FolderShare {
  id: string;
  folderId: string;
  sharedWithUserId: string | null;
  sharedWithDepartmentId: string | null;
  sharedByUserId: string;
  createdAt: string;
}

export interface FileVersion {
  id: string;
  version: number;
  createdAt: string;
  uploadedByName?: string;
  size?: number;
}

export type NotificationType = 'TASK' | 'DOCUMENT' | 'PROJECT' | 'SYSTEM' | string;

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type?: NotificationType;
  isRead: boolean;
  link?: string | null;
  payload?: Record<string, unknown>;
  createdAt: string;
}

// Cac interface duoi day khop CHINH XAC voi response cua Analytics Service
// (apps/analytics-service/src/analytics/analytics.service.ts) - xem ghi chu tai cac ham
// fetch* trong features/dashboard/api.ts va features/analytics/api.ts de biet cach quy doi.
export interface AnalyticsSummary {
  totalTasksCreated: number;
  totalTasksCompleted: number;
  completionRate: number;
  newDocumentsThisWeek: number;
  activeUsersLast7Days: number;
}

export interface TaskTrendPoint {
  date: string;
  created: number;
  completed: number;
}

export interface TaskStatusBreakdownItem {
  status: string;
  count: number;
}

export interface DocumentActivityPoint {
  date: string;
  uploads: number;
  shares: number;
}

export interface ProjectProgressItem {
  projectId: string;
  progress: number;
  completedTasks: number;
  totalTasks: number;
}

export interface RecentActivityItem {
  id: string;
  actorId: string | null;
  action: string;
  createdAt: string;
}

// 23/09/2026: pham vi hien thi thong bao/hoat dong theo cap do nguoi dung (Org Admin/Manager/
// Employee) - xem NotificationsService.resolveVisibleUserIds() (notification-service) va
// AnalyticsService.getRecentActivity() (analytics-service). Dung chung 1 type FE cho ca 2 tinh
// nang vi cung 3 gia tri/y nghia, du 2 backend dinh nghia doc lap.
export type VisibilityScope = 'organization' | 'department' | 'self';

export type DateRangeOption = '7d' | '30d' | 'quarter';

export const DATE_RANGE_OPTIONS: DateRangeOption[] = ['7d', '30d', 'quarter'];

// 20/08/2026: DATE_RANGE_LABEL_VI (map tinh, chi tieng Viet) da bo - rollout i18n, dung
// t('common:enums.dateRange.'+range) qua useTranslation() thay the.

// 28/07/2026: kieu du lieu cho GET /analytics/ai-insights (tinh nang "Nhan xet AI").
// 22/09/2026: thiet ke lai - thay 1 doan van tu do (AI viet, frontend regex-tach 3 gach dau dong)
// bang mang insight CO CAU TRUC (AI chi xep hang/dien giai, so lieu BACKEND tu tinh - xem
// apps/analytics-service/src/ai-insights/ai-insights.service.ts). Moi insight -> 1 card rieng.
export type InsightSeverity = 'critical' | 'warning' | 'info';
export type InsightScope = 'organization' | 'department' | 'project';

// 24/09/2026: Layer 5 Recommendation Engine - mo rong "Nhan xet AI" (POST /analytics/ai-insights,
// xem AiInsightsService.generateInsights()) de tra ve them "Ke hoach hanh dong" khi request kem
// du lieu Phat hien bat thuong (AnomalyItem[]; 11/12/2026: nay lay tu du bao nen cua ml-service).
export type ActionPlanPriority = 'high' | 'medium' | 'low';

export interface ActionPlanItem {
  action: string;
  priority: ActionPlanPriority;
  reason: string;
  expectedEffect: string;
  effort: string;
}

export interface StructuredInsight {
  scope: InsightScope;
  /** null khi scope='organization'. UUID tho (departmentId/projectId) - frontend tu resolve ten qua useDepartmentsQuery()/useProjectNameMap(). */
  scopeId: string | null;
  severity: InsightSeverity;
  metric: string;
  headline: string;
  detail: string;
  recommendation: string | null;
  /** null khi AI khong de xuat gi them, HOAC khi goi qua GET (khong kem du lieu bat thuong). */
  actionPlan: ActionPlanItem | null;
  evidence: {
    value: number;
    comparisonValue: number | null;
    /** 26/10/2026: moc so sanh - 'department' khi Manager chi quet phong ban minh (khong co so lieu toan to chuc). Tuy chon (cache cu chua co truong nay). */
    comparisonScope?: InsightScope | null;
    unit: 'percent';
  };
}

/** 22/09/2026: TOAN BO pham vi da quet (khong chi 2-4 muc duoc AI chon) - dung de ve bieu do so
 *  sanh day du (xem AiInsightsChart.tsx), cho thay AI da can nhac tren nen du lieu day du. */
export interface AiInsightCandidateSummary {
  scope: InsightScope;
  scopeId: string | null;
  completionRate: number;
}

export interface AiInsightsResult {
  range: string;
  generatedAt: string;
  /** 11/12/2026: nha cung cap AI da viet ('claude' | 'gemini' | 'groq' | 'openai') hoac 'rules' (theo quy tac). */
  source: string;
  insights: StructuredInsight[];
  candidates: AiInsightCandidateSummary[];
}

// 24/09/2026: kieu du lieu cho GET /analytics/drill-down (Layer 2 Diagnostic - xem
// apps/analytics-service/src/analytics/analytics.service.ts getDrillDown()). Khac InsightScope o
// tren (khong co 'organization' - drill-down luon can 1 scopeId cu the).
export type DrillDownScope = 'department' | 'project';

export interface DrillDownResult {
  scope: DrillDownScope;
  scopeId: string;
  totalTasks: number;
  notDoneTasks: number;
  overdueTasks: number;
  /** null neu khong co task nao (trong pham vi) dang chua xong co nguoi duoc gan. */
  topAssignee: { userId: string; notDoneTaskCount: number } | null;
}

// 24/09/2026: kieu du lieu cho POST /ml/anomalies (Layer 3 Anomaly Detection - apps/ml-service,
// scikit-learn IsolationForest that). userId la UUID tho (database-per-service, khong resolve ten
// - frontend tu join qua useUserNameMap() nhu cac tinh nang khac).
export type AnomalyMetric = 'completionRate' | 'overdueTasks' | 'attendanceRate';

export interface AnomalyDeviation {
  metric: AnomalyMetric;
  value: number;
  teamAverage: number;
  direction: 'down' | 'up';
}

export interface AnomalyItem {
  userId: string;
  metrics: {
    totalTasks: number;
    completionRate: number;
    overdueTasks: number;
    attendanceRate: number;
  };
  topDeviation: AnomalyDeviation;
}

// 11/12/2026: GET /analytics/live-analysis - phan tich nen (thay nut "Tao nhan xet AI"/"Chay phat hien bat thuong").
// predictions = ket qua mo hinh tu huan luyen cua ml-service (xem apps/analytics-service/src/live-analysis/live-analysis.types.ts).
export type PredictionMethod = 'ridge' | 'average' | 'none' | 'logistic' | 'stage' | 'rule';

export interface MlPredictions {
  generatedAt: string;
  revenue: {
    method: PredictionMethod;
    historyDays: number;
    last30: number;
    next30: number;
    wape: number | null;
    series: { date: string; actual: number | null; forecast: number | null }[];
  };
  /** null khi khong co quyen deal:view. */
  deals: {
    method: PredictionMethod;
    trainedOn: number;
    winRate: number | null;
    openCount: number;
    pipelineWeighted: number;
    pipelineOpenValue: number;
    items: {
      dealId: string;
      title: string | null;
      value: number;
      stageName: string | null;
      stageProbability: number;
      winProbability: number;
      expectedCloseDate: string | null;
    }[];
  } | null;
  tasks: {
    method: PredictionMethod;
    trainedOn: number;
    /** null khi xem theo pham vi phong ban (so tong cua ca to chuc). */
    lateRate: number | null;
    overdueOpen: number | null;
    upcomingCount: number | null;
    items: { taskId: string; projectId: string | null; title: string | null; assigneeId: string | null; dueDate: string; risk: number }[];
  };
  anomalies: { sampleSize: number; items: AnomalyItem[] };
}

export interface LiveAnalysis extends AiInsightsResult {
  predictions: MlPredictions | null;
}

// 28/07/2026: kieu du lieu cho GET /failed-events (Dead Letter Queue) - Sự kiện xử lý nội bộ
// (Kafka) that bai vinh vien hoac het luot thu lai tu dong, phuc vu man hinh chan doan cho Org
// Admin (features/admin/FailedEventsPage.tsx). CHUA CHAC CHAN backend tra ve "_id" hay "id" cho
// khoa chinh - khai bao ca hai (deu optional) de FE khong vo neu lech, xem ghi chu tai
// features/admin/api.ts (fetchFailedEvents) va FailedEventsPage.tsx ve cach chon truong nao dung.
export type FailedEventErrorType = 'MALFORMED_JSON' | 'INVALID_ENVELOPE' | 'PERMANENT_DATA_ERROR' | 'RETRY_EXHAUSTED';

export interface FailedEvent {
  _id?: string;
  id?: string;
  eventId: string | null;
  eventType: string | null;
  organizationId: string | null;
  sourceService: string;
  sourceTopic: string;
  errorType: FailedEventErrorType;
  errorMessage: string;
  attempts: number;
  rawPayload: string;
  failedAt: string;
  createdAt: string;
}

// 15/09/2026: Lich cong ty (HRM-lite mo rong, theo yeu cau GVHD) - Technical_Spec.md "Lich cong ty".
// 04/11/2026: them MAKEUP_WORKDAY (ngay lam bu) - ngay nghi trong tuan nhung cong ty yeu cau di lam.
export type CalendarEventType = 'HOLIDAY' | 'EVENT' | 'MAKEUP_WORKDAY';

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  type: CalendarEventType;
  startDate: string;
  endDate: string;
  createdByUserId: string;
  // 03/10/2026: moi - cap bac (tier) cua nguoi TAO muc lich nay tai THOI DIEM tao (1=Employee,
  // 2=Manager, 3=Org Admin, tinh theo permission chu khong doan ten vai tro - xem chu thich tai
  // CompanyCalendar.tsx) - dung de quyet dinh ai duoc sua/xoa muc lich KHONG PHAI do minh tao
  // (Manager/Org Admin voi cap bac CAO HON nguoi tao moi duoc can thiep, mirror co che "cap tren
  // sua duoc viec cua cap duoi" thay vi chi 1 nhom CALENDAR_MANAGE duy nhat nhu truoc).
  createdByRank: number;
  createdAt: string;
}

// 04/08/2026: CRM-lite (khach hang, co hoi ban hang) - Technical_Spec.md muc 16.
export interface Customer {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  notes?: string | null;
  ownerUserId: string;
  /** So deal DANG hoat dong (chua WON/LOST) - GET /customers tra ve tinh gop san. */
  openDealCount?: number;
  openDealValue?: number;
  createdAt: string;
  updatedAt: string;
}

export type DealStage = 'NEW' | 'CONTACTED' | 'PROPOSAL' | 'NEGOTIATION' | 'WON' | 'LOST';

export const DEAL_STAGES: DealStage[] = ['NEW', 'CONTACTED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST'];

// 20/08/2026: DEAL_STAGE_LABEL_VI (map tinh, chi tieng Viet) da bo - rollout i18n, dung
// t('crm:enums.dealStage.'+stage) qua useTranslation() thay the.

export interface Deal {
  id: string;
  customerId: string;
  title: string;
  value: number;
  stage: DealStage;
  expectedCloseDate?: string | null;
  closedAt?: string | null;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
  // 10/12/2026: quy trinh va giai doan tu cau hinh (stage o tren chi con la gia tri cu / ket qua).
  pipelineId?: string | null;
  stageId?: string | null;
  pipelineStage?: PipelineStage | null;
}

// 10/12/2026: quy trinh ban hang tu cau hinh.
export type PipelineStageKind = 'OPEN' | 'WON' | 'LOST';

export interface PipelineStage {
  id: string;
  pipelineId: string;
  name: string;
  kind: PipelineStageKind;
  probability: number;
  sortOrder: number;
  dealCount?: number;
}

export interface SalesPipeline {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  stages: PipelineStage[];
}

export interface DealForecast {
  pipelineId: string | null;
  openDeals: number;
  total: number;
  weighted: number;
  byStage: Array<{ stageId: string; name: string; probability: number; count: number; total: number; weighted: number }>;
  byMonth: Array<{ month: string | null; count: number; total: number; weighted: number }>;
}

// 05/08/2026: HRM-lite (cham cong photo-proof, nghi phep) - Technical_Spec.md muc 17.
export interface Attendance {
  id: string;
  userId: string;
  workDate: string;
  checkInAt: string;
  // 13/08/2026: co "on-site"/"off-site" - null = khong co du lieu de danh gia (thieu quyen vi
  // tri hoac toa do van phong chua cau hinh), KHAC voi false (co toa do, ngoai ban kinh van
  // phong). Chi la tin hieu THEM cho Manager doi chieu, khong phai co che chan cham cong - xem
  // Technical_Spec.md muc 17.
  checkInIsOnSite?: boolean | null;
  checkOutAt?: string | null;
  checkOutIsOnSite?: boolean | null;
  // 24/10/2026: Face recognition (verify 1:1) - CANH BAO MEM, mirror CHINH XAC checkInIsOnSite o
  // tren (null = chua dang ky khuon mat/khong co du lieu, khac false). Xem Technical_Spec.md.
  checkInFaceMatchScore?: number | null;
  checkInFaceMatched?: boolean | null;
  checkOutFaceMatchScore?: number | null;
  checkOutFaceMatched?: boolean | null;
  createdAt: string;
  updatedAt: string;
}

// 10/12/2026: CANCELLED - nguoi nop tu huy (truoc day hien la REJECTED).
export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

// 20/08/2026: LEAVE_REQUEST_STATUS_LABEL_VI (map tinh, chi tieng Viet) da bo - rollout i18n, dung
// t('hrm:enums.leaveRequestStatus.'+status) qua useTranslation() thay the.

// 04/11/2026: loai nghi gui rieng (khong ghep tien to vao reason nua).
export type LeaveType = 'ANNUAL' | 'SICK' | 'UNPAID';

export interface LeaveRequest {
  id: string;
  userId: string;
  startDate: string;
  endDate: string;
  reason: string;
  // 04/11/2026: may chu tra ve loai nghi va so ngay lam viec tinh theo lich cong ty; don cu co the
  // thieu, khi do giao dien lui ve parseLeaveReason()/calculateWorkingDays().
  leaveType?: LeaveType;
  workingDays?: number;
  // 10/12/2026: nghi nua ngay - ngay dau chi nghi chieu / ngay cuoi chi nghi sang.
  startAfternoon?: boolean;
  endMorning?: boolean;
  status: LeaveRequestStatus;
  approverId?: string | null;
  decisionNote?: string | null;
  decidedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

// 22/09/2026: giai trinh cham cong va dang ky tang ca (HRM-lite mo rong) - thay the du lieu gia
// lap bang localStorage truoc day (xem apps/hrm-service/src/entities/attendance-adjustment.entity.ts,
// overtime-request.entity.ts). Cung quy uoc "review metadata" voi LeaveRequest o tren
// (approverId/decisionNote/decidedAt).
export type AttendanceAdjustmentStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AttendanceAdjustment {
  id: string;
  attendanceId: string;
  userId: string;
  workDate: string;
  originalCheckInAt?: string | null;
  originalCheckOutAt?: string | null;
  proposedCheckInAt: string;
  proposedCheckOutAt: string;
  reason: string;
  status: AttendanceAdjustmentStatus;
  approverId?: string | null;
  decisionNote?: string | null;
  decidedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type OvertimeMultiplierType = 'WEEKDAY' | 'WEEKEND' | 'HOLIDAY';
export type OvertimeRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface OvertimeRequest {
  id: string;
  userId: string;
  workDate: string;
  otStart: string;
  otEnd: string;
  multiplierType: OvertimeMultiplierType;
  multiplier: number;
  estimatedHours: number;
  reason: string;
  status: OvertimeRequestStatus;
  approverId?: string | null;
  decisionNote?: string | null;
  decidedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

// 28/09/2026: Messaging Service (nhắn tin nội bộ 1:1 và nhóm/kênh) - khớp CHÍNH XÁC với response
// của apps/messaging-service (xem ConversationsService/MessagesService, không sửa được backend).
export type ConversationType = 'DIRECT' | 'GROUP';

/** GET /conversations (ConversationListItem) - KHÔNG có trường createdBy (backend cố ý không trả
 *  về trong danh sách, chỉ có ở response tạo/cập nhật - xem ConversationWithOwner bên dưới và
 *  features/messaging/hooks.ts về cách FE suy ra "người tạo nhóm" từ các nguồn khác). */
export interface Conversation {
  id: string;
  type: ConversationType;
  name: string | null;
  participantUserIds: string[];
  lastMessage: { body: string; senderId: string; createdAt: string } | null;
  unreadCount: number;
}

/** Response của POST /conversations và PATCH /conversations/:id/participants - CÓ createdBy
 *  (khác Conversation ở trên, vốn dùng cho GET /conversations dạng danh sách). */
export interface ConversationWithOwner {
  id: string;
  type: ConversationType;
  name: string | null;
  participantUserIds: string[];
  createdBy: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

// 15/10/2026: Inventory Service (Danh muc san pham + Kho, gan giao dich khach hang de phan tich
// xu huong thi truong) - Technical_Spec.md muc 22.
export interface ProductCategory {
  id: string;
  name: string;
  description?: string | null;
  /** So san pham dang thuoc danh muc nay - GET /product-categories tra ve tinh gop san. */
  productCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  sku: string;
  description?: string | null;
  unitPrice: number;
  imageObjectKey?: string | null;
  /** URL tai anh co chu ky tam thoi (15 phut) - GET /products tra ve tinh san, KHONG luu lau dai. */
  imageUrl?: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  name: string;
  address?: string | null;
  /** Tong ton kho gop tat ca san pham - GET /warehouses tra ve tinh gop san. */
  totalStockQuantity?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseStock {
  id: string;
  warehouseId: string;
  warehouse?: Warehouse;
  productId: string;
  product?: Product;
  quantity: number;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

export interface StockMovement {
  id: string;
  warehouseId: string;
  warehouse?: Warehouse;
  productId: string;
  product?: Product;
  type: StockMovementType;
  /** Co dau (am/duong) - IN phai duong, OUT phai am, ADJUSTMENT ca 2 dau - xem CreateStockMovementDto (BE). */
  quantityDelta: number;
  note?: string | null;
  actorUserId: string;
  createdAt: string;
}

/** "Gan mat hang cho khach hang" - nguon du lieu cho phan tich xu huong thi truong. */
export interface CustomerPurchase {
  id: string;
  customerId: string;
  productId: string;
  product?: Product;
  warehouseId?: string | null;
  quantity: number;
  unitPriceAtPurchase: number;
  purchasedAt: string;
  note?: string | null;
  actorUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductSalesTrendPoint {
  date: string;
  unitsSold: number;
  revenue: number;
}

/** productId/categoryId la UUID tho - frontend tu ghep ten qua GET /products (giong ProjectProgressItem.projectId). */
export interface TopProduct {
  productId: string;
  categoryId: string;
  unitsSold: number;
  revenue: number;
}

// 04/11/2026: bang cong do may chu tinh (hrm-service, module timesheets) - giao dien chi hien thi.
export type TimesheetSymbol = 'X' | 'Q' | 'LN' | 'P' | 'OM' | 'KL' | 'L' | 'V';
export const TIMESHEET_SYMBOLS: TimesheetSymbol[] = ['X', 'Q', 'LN', 'P', 'OM', 'KL', 'L', 'V'];
export type TimesheetPeriodStatus = 'OPEN' | 'LOCKED';

export interface TimesheetPeriod {
  status: TimesheetPeriodStatus;
  lockedAt?: string | null;
  lockedByUserId?: string | null;
  unlockedAt?: string | null;
  unlockReason?: string | null;
}

export interface WorkSchedule {
  workingWeekdays: number[]; // 0 = Chu nhat
  workStart: string; // HH:mm
  workEnd: string;
  lateGraceMinutes: number;
  earlyLeaveGraceMinutes: number;
  breakMinutes: number;
}

// 11/12/2026: nhieu lich lam viec (gan theo phong ban/nguoi), ca va bang xep ca.
export interface WorkScheduleItem extends WorkSchedule {
  id: string;
  name: string;
  isDefault: boolean;
  hoursPerDay: number;
}

export interface WorkScheduleAssignment {
  targetType: 'DEPARTMENT' | 'USER';
  targetId: string;
  scheduleId: string;
}

export interface WorkShift {
  id: string;
  name: string;
  code: string;
  startTime: string; // HH:mm, endTime <= startTime nghia la qua nua dem
  endTime: string;
  breakMinutes: number;
  lateGraceMinutes: number;
  earlyLeaveGraceMinutes: number;
  isActive: boolean;
}

/** shiftId null = ngay nghi theo bang xep ca. */
export interface RosterEntry {
  userId: string;
  workDate: string;
  shiftId: string | null;
}

export interface TimesheetRow {
  userId: string;
  departmentId?: string | null;
  joinedAt?: string | null;
  actualDays: number;
  offDayWorkDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  paidHolidayDays: number;
  absentDays: number;
  paidDays: number;
  expectedDays: number;
  totalActualHours: number;
  totalExpectedHours: number;
  lateCount: number;
  earlyLeaveCount: number;
  missingCheckOutCount: number;
  otHours: number;
  approvedOtHours: number;
  hasManual: boolean;
  isNewMember: boolean;
  status: 'sufficient' | 'insufficient' | 'notJoined';
}

export interface TimesheetMonth {
  month: string;
  period: TimesheetPeriod;
  schedule: WorkSchedule;
  standardDays: number;
  rows: TimesheetRow[];
}

export interface TimesheetDay {
  date: string;
  symbol: TimesheetSymbol | null;
  workValue: number;
  isWorkingDay: boolean;
  holidayName?: string | null;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedHours: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  otHours: number;
  isManual: boolean;
  note?: string | null;
  // 10/12/2026: ngay chia doi (nghi nua ngay); thieu o ban chup ky cong cu.
  halves?: { morning: TimesheetSymbol | null; afternoon: TimesheetSymbol | null } | null;
  // 11/12/2026: ca duoc xep ngay nay (bang xep ca); null/thieu = theo lich.
  shift?: { code: string; name: string } | null;
}

export interface TimesheetUserDetail {
  month: string;
  period: TimesheetPeriod;
  summary: TimesheetRow;
  days: TimesheetDay[];
}

export type TimesheetExceptionType = 'LATE' | 'EARLY_LEAVE' | 'ABSENT' | 'MISSING_CHECKOUT' | 'NOT_CHECKED_IN' | 'OT_NO_ATTENDANCE';
export const TIMESHEET_EXCEPTION_TYPES: TimesheetExceptionType[] = [
  'LATE',
  'EARLY_LEAVE',
  'ABSENT',
  'MISSING_CHECKOUT',
  'NOT_CHECKED_IN',
  'OT_NO_ATTENDANCE',
];

export interface TimesheetPending {
  leave: number;
  overtime: number;
  adjustment: number;
}

export interface TimesheetExceptionRow {
  type: TimesheetExceptionType;
  userId: string;
  workDate: string;
  minutes?: number | null;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  otHours?: number | null;
}

export interface TimesheetExceptions extends PaginatedResponse<TimesheetExceptionRow> {
  counts: Record<TimesheetExceptionType, number>;
  pending: TimesheetPending;
}

export interface LeaveBalanceAdjustment {
  id: string;
  userId: string;
  year: number;
  days: number;
  note: string;
  createdByUserId: string;
  createdAt: string;
}
