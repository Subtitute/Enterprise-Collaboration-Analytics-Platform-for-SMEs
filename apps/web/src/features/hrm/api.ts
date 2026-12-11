import { isAxiosError } from 'axios';
import { apiClient } from '@/lib/api-client';
import type { FaceCheck } from './face-result';
import type {
  Attendance,
  AttendanceAdjustment,
  CalendarEvent,
  CalendarEventType,
  LeaveBalanceAdjustment,
  LeaveRequest,
  LeaveRequestStatus,
  LeaveType,
  OvertimeMultiplierType,
  OvertimeRequest,
  PaginatedResponse,
  TimesheetDay,
  TimesheetExceptions,
  TimesheetExceptionType,
  TimesheetMonth,
  TimesheetPending,
  TimesheetSymbol,
  TimesheetUserDetail,
  WorkSchedule,
  RosterEntry,
  WorkScheduleAssignment,
  WorkScheduleItem,
  WorkShift,
} from '@/types';
import type { CheckInLocation } from './components/CheckInCamera';

/** 13/08/2026: `location` la tuy chon - khong gui field neu khong co (xem CheckInCamera.tsx). */
function appendLocation(form: FormData, location?: CheckInLocation) {
  if (!location) return;
  form.append('latitude', String(location.latitude));
  form.append('longitude', String(location.longitude));
}

export interface FaceVerifyResult {
  enrolled: boolean;
  score?: number | null;
  matched?: boolean | null;
  // 28/10/2026: nguong khop de hien "x% / nguong y%" va token ky diem gui kem cham cong.
  threshold?: number;
  token?: string | null;
}

/** 28/10/2026: cham cong tra kem ket qua doi chieu de giao dien bao ngay phan tram/ly do. */
export interface AttendanceSubmitResult {
  attendance: Attendance;
  face: FaceCheck;
}

/**
 * 24/10/2026: Face recognition (verify 1:1) cho cham cong - goi `ml-service` qua CUNG apiClient
 * (Gateway proxy `/api/v1/ml/*` da co san, xem proxy-routes.config.ts) - KHONG qua `/attendance/*`
 * cua hrm-service, 2 service HOAN TOAN doc lap, khong goi HTTP noi bo lan nhau (mirror quy uoc
 * toan du an).
 */
// 26/10/2026: dang ky/xoa khuon mat chuyen sang features/face/api.ts (kho anh nhan dien + dong y,
// Technical_Spec.md muc 27) - o day chi con verify khi cham cong.

// 24/10/2026 (fix phat hien qua QA doc lap): Gateway dat timeout rieng 120s cho nhom route
// `/api/v1/ml/*` (proxy-routes.config.ts, EXTENDED_PROXY_TIMEOUT_MS - vi /ml/anomalies co the
// chay lau), nhung /face/verify can NGUOC LAI: PHAI tra loi NHANH, vi day la 1 buoc PHU them
// TRUOC check-in thuc su - khong co timeout rieng o day, 1 lan ml-service cham/treo se khien
// nguoi dang cham cong cho toi 120s truoc khi request check-in THAT SU duoc gui di, hoan toan di
// nguoc tinh than "khong lam cham cham cong" ma getCurrentLocationSoft() (CheckInCamera.tsx) da
// lam dung (timeout 5s). Dung cung do dai 5s de dong bo.
const FACE_VERIFY_TIMEOUT_MS = 5000;

/**
 * CANH BAO MEM, KHONG BAO GIO throw - checkIn()/checkOut() ben duoi goi ham nay TRUOC khi gui
 * check-in/out thuc su va LUON tiep tuc cham cong du ket qua la gi (mirror getCurrentLocationSoft()
 * o CheckInCamera.tsx). 28/10/2026: tra ve ly do thay vi `undefined` cam lang (chua dang ky / khong
 * thay mat / dich vu cham) de giao dien bao cho nguoi dung, va giu token ky diem thay cho diem tho.
 */
async function verifyFaceSoft(photo: Blob): Promise<FaceCheck> {
  try {
    const result = await verifyFace(photo);
    if (!result.enrolled) return { status: 'notEnrolled' };
    if (!result.token) return { status: 'unavailable' };
    return { status: 'scored', token: result.token, threshold: result.threshold };
  } catch (error) {
    // ml-service tra 400 khi anh khong co dung 1 khuon mat du ro (FACE_NONE/FACE_MULTIPLE/...).
    return { status: isAxiosError(error) && error.response?.status === 400 ? 'noFace' : 'unavailable' };
  }
}

export async function verifyFace(photo: Blob): Promise<FaceVerifyResult> {
  const form = new FormData();
  form.append('photo', photo, 'verify.jpg');
  const { data } = await apiClient.post<FaceVerifyResult>('/ml/face/verify', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: FACE_VERIFY_TIMEOUT_MS,
  });
  return data;
}

/** 28/10/2026: gui token ky diem (thay `faceMatchScore` tho) - khong co token thi khong gui field, mirror appendLocation() o tren. */
function appendFaceMatchToken(form: FormData, token?: string) {
  if (!token) return;
  form.append('faceMatchToken', token);
}

export async function checkIn(photo: Blob, location?: CheckInLocation): Promise<AttendanceSubmitResult> {
  const face = await verifyFaceSoft(photo);
  const form = new FormData();
  form.append('photo', photo, 'checkin.jpg');
  appendLocation(form, location);
  appendFaceMatchToken(form, face.token);
  const { data } = await apiClient.post<Attendance>('/attendance/check-in', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return { attendance: data, face };
}

export async function checkOut(photo: Blob, location?: CheckInLocation): Promise<AttendanceSubmitResult> {
  const face = await verifyFaceSoft(photo);
  const form = new FormData();
  form.append('photo', photo, 'checkout.jpg');
  appendLocation(form, location);
  appendFaceMatchToken(form, face.token);
  const { data } = await apiClient.post<Attendance>('/attendance/check-out', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return { attendance: data, face };
}

export async function fetchMyAttendance(params: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<Attendance>> {
  const { data } = await apiClient.get<PaginatedResponse<Attendance>>('/attendance/me', { params });
  return data;
}

/**
 * Danh sach cham cong TOAN TO CHUC - CHI Manager/Org Admin (PERMISSIONS.ATTENDANCE_VIEW) goi
 * duoc, tra 403 voi Employee thuong - component goi ham nay PHAI tu xu ly 403 nhu "khong ap
 * dung" (mirror fetchPendingLeaveRequests() o duoi, xem AttendancePage.tsx).
 *
 * 03/10/2026: bo sung `userId` (tuy chon) - loc cham cong cua DUY NHAT 1 nhan vien, dung boi
 * useEmployeeAttendanceQuery() (AttendanceDetailPage.tsx) thay vi phai them 1 ham fetch rieng -
 * backend (AttendanceQueryDto, apps/hrm-service) da ho tro san tham so nay.
 *
 * 03/10/2026 (tiep): bo sung `startDate`/`endDate` - phat hien qua rieng soat: ban cu luon goi
 * `limit:100` roi loc thang client-side (xem useAllAttendanceQuery()), nen 1 to chuc vuot qua 100
 * dong cham cong tong co the khien chon 1 thang CU hien sai thanh "khong co du lieu" (du lieu that
 * su bi "day" ra khoi 100 dong dau, luon la cac dong MOI nhat). Backend da ho tro loc khoang ngay
 * (mirror calendar-events) - truyen dung khoang thang dang xem de server loc tai nguon.
 */
export async function fetchAllAttendance(
  params: { page?: number; limit?: number; userId?: string; startDate?: string; endDate?: string } = {},
): Promise<PaginatedResponse<Attendance>> {
  const { data } = await apiClient.get<PaginatedResponse<Attendance>>('/attendance', { params });
  return data;
}

export async function getAttendancePhotoUrl(id: string, kind: 'checkin' | 'checkout'): Promise<string> {
  const { data } = await apiClient.get<{ url: string }>(`/attendance/${id}/photo`, { params: { kind } });
  return data.url;
}

export interface CreateLeaveRequestPayload {
  startDate: string;
  endDate: string;
  reason: string;
  // 04/11/2026: gui loai nghi rieng, khong ghep tien to vao reason nua.
  leaveType?: LeaveType;
  // 10/12/2026: nghi nua ngay.
  startAfternoon?: boolean;
  endMorning?: boolean;
}

export async function createLeaveRequest(payload: CreateLeaveRequestPayload): Promise<LeaveRequest> {
  const { data } = await apiClient.post<LeaveRequest>('/leave-requests', payload);
  return data;
}

export async function fetchMyLeaveRequests(params: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<LeaveRequest>> {
  const { data } = await apiClient.get<PaginatedResponse<LeaveRequest>>('/leave-requests/me', { params });
  return data;
}

/**
 * Danh sach cho duyet toan to chuc - CHI Manager/Org Admin (PERMISSIONS.LEAVE_REQUEST_VIEW) goi
 * duoc, tra 403 voi Employee thuong. Component goi ham nay PHAI tu xu ly 403 nhu "khong ap dung
 * voi minh" (an muc duyet di) thay vi hien banner loi - xem LeaveRequestsPage.tsx.
 */
export async function fetchPendingLeaveRequests(params: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<LeaveRequest>> {
  const { data } = await apiClient.get<PaginatedResponse<LeaveRequest>>('/leave-requests', {
    params: { status: 'PENDING' as LeaveRequestStatus, ...params },
  });
  return data;
}

/**
 * 03/10/2026: lich su nghi phep DAY DU (khong loc status) cua DUY NHAT 1 nhan vien - CHI
 * Manager/Org Admin (PERMISSIONS.LEAVE_REQUEST_VIEW) goi duoc, dung boi
 * useEmployeeLeaveRequestsQuery() (LeaveRequestDetailPage.tsx). Cung endpoint GET /leave-requests
 * voi fetchPendingLeaveRequests() o tren (LeaveRequestQueryDto da ho tro san tham so `userId`,
 * mirror dung co che `userId` cua fetchAllAttendance() o tren).
 */
export async function fetchLeaveRequestsForUser(userId: string, params: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<LeaveRequest>> {
  const { data } = await apiClient.get<PaginatedResponse<LeaveRequest>>('/leave-requests', {
    params: { userId, ...params },
  });
  return data;
}

export async function approveLeaveRequest(id: string, decisionNote?: string): Promise<LeaveRequest> {
  const { data } = await apiClient.patch<LeaveRequest>(`/leave-requests/${id}/approve`, { decisionNote });
  return data;
}

export async function rejectLeaveRequest(id: string, decisionNote?: string): Promise<LeaveRequest> {
  const { data } = await apiClient.patch<LeaveRequest>(`/leave-requests/${id}/reject`, { decisionNote });
  return data;
}

export async function cancelLeaveRequest(id: string): Promise<LeaveRequest> {
  const { data } = await apiClient.patch<LeaveRequest>(`/leave-requests/${id}/cancel`);
  return data;
}

// 22/09/2026: so du phep theo Luat LD VN (HRM-lite mo rong, theo de xuat cua Tien). `entitledDays`/
// `remainingDays` CO Y KHONG co trong response nay - xem chu thich chi tiet tai
// LeaveRequestsService.getMyBalance() (apps/hrm-service): can User.createdAt (ngay vao lam, song o
// database rieng cua IAM Service) de tinh thuong nien, frontend tu ghep not qua useOrgUsersQuery()
// da co san (xem LeaveRequestsPage.tsx).
// 04/11/2026: may chu nay tinh san thuc huong/tham nien/dieu chinh (hrm-service), giao dien khong tu ghep nua.
export interface LeaveBalance {
  year: number;
  usedDays: number;
  baseDaysPerYear: number;
  seniorityYearsPerBonusDay: number;
  pendingDays: number;
  adjustmentDays: number;
  seniorityBonusDays: number;
  entitledDays: number;
  remainingDays: number;
}

export async function fetchMyLeaveBalance(): Promise<LeaveBalance> {
  const { data } = await apiClient.get<LeaveBalance>('/leave-requests/me/balance');
  return data;
}

export interface LeavePolicy {
  id: string;
  organizationId: string;
  baseDaysPerYear: number;
  seniorityYearsPerBonusDay: number;
  // 10/12/2026: tran gio lam them do doanh nghiep dat.
  overtimeMonthlyCapHours: number;
  overtimeYearlyCapHours: number;
}

export interface UpdateLeavePolicyPayload {
  baseDaysPerYear?: number;
  seniorityYearsPerBonusDay?: number;
  overtimeMonthlyCapHours?: number;
  overtimeYearlyCapHours?: number;
}

/** Khong yeu cau permission dac biet de XEM (moi nhan vien can biet chinh sach) - chi PATCH moi can PERMISSIONS.ORG_MANAGE. */
export async function fetchLeavePolicy(): Promise<LeavePolicy> {
  const { data } = await apiClient.get<LeavePolicy>('/leave-policy');
  return data;
}

export async function updateLeavePolicy(payload: UpdateLeavePolicyPayload): Promise<LeavePolicy> {
  const { data } = await apiClient.patch<LeavePolicy>('/leave-policy', payload);
  return data;
}

// 22/09/2026: giai trinh cham cong - thay the du lieu gia lap bang localStorage truoc day (xem
// attendance-adjustments.controller.ts, apps/hrm-service). Mirror dung cac ham LeaveRequest o tren.
export interface CreateAttendanceAdjustmentPayload {
  attendanceId: string;
  proposedCheckInAt: string;
  proposedCheckOutAt: string;
  reason: string;
}

export async function createAttendanceAdjustment(payload: CreateAttendanceAdjustmentPayload): Promise<AttendanceAdjustment> {
  const { data } = await apiClient.post<AttendanceAdjustment>('/attendance-adjustments', payload);
  return data;
}

export async function fetchMyAttendanceAdjustments(params: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<AttendanceAdjustment>> {
  const { data } = await apiClient.get<PaginatedResponse<AttendanceAdjustment>>('/attendance-adjustments/me', { params });
  return data;
}

/** Danh sach cho duyet toan to chuc - CHI Manager/Org Admin (PERMISSIONS.ATTENDANCE_ADJUSTMENT_VIEW) goi duoc. */
export async function fetchPendingAttendanceAdjustments(params: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<AttendanceAdjustment>> {
  const { data } = await apiClient.get<PaginatedResponse<AttendanceAdjustment>>('/attendance-adjustments', {
    params: { status: 'PENDING', ...params },
  });
  return data;
}

/** 22/09/2026: danh sach giai trinh DA DUYET toan to chuc, khong loc thang (to chuc quy mo nho) -
 *  dung de hien badge "Đã sửa công" tren bang cham cong (xem AttendanceStatusBadge, AttendancePage.tsx). */
export async function fetchApprovedAttendanceAdjustments(): Promise<AttendanceAdjustment[]> {
  const { data } = await apiClient.get<PaginatedResponse<AttendanceAdjustment>>('/attendance-adjustments', {
    params: { status: 'APPROVED', limit: 500 },
  });
  return data.data;
}

export async function approveAttendanceAdjustment(id: string, decisionNote?: string): Promise<AttendanceAdjustment> {
  const { data } = await apiClient.patch<AttendanceAdjustment>(`/attendance-adjustments/${id}/approve`, { decisionNote });
  return data;
}

export async function rejectAttendanceAdjustment(id: string, decisionNote?: string): Promise<AttendanceAdjustment> {
  const { data } = await apiClient.patch<AttendanceAdjustment>(`/attendance-adjustments/${id}/reject`, { decisionNote });
  return data;
}

// 22/09/2026: dang ky tang ca (OT) - thay the du lieu gia lap bang localStorage truoc day (xem
// overtime-requests.controller.ts, apps/hrm-service). Mirror dung cac ham LeaveRequest o tren.
export interface CreateOvertimeRequestPayload {
  workDate: string;
  otStart: string;
  otEnd: string;
  multiplierType: OvertimeMultiplierType;
  reason: string;
}

export async function createOvertimeRequest(payload: CreateOvertimeRequestPayload): Promise<OvertimeRequest> {
  const { data } = await apiClient.post<OvertimeRequest>('/overtime-requests', payload);
  return data;
}

export async function fetchMyOvertimeRequests(params: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<OvertimeRequest>> {
  const { data } = await apiClient.get<PaginatedResponse<OvertimeRequest>>('/overtime-requests/me', { params });
  return data;
}

/** Danh sach cho duyet toan to chuc - CHI Manager/Org Admin (PERMISSIONS.OVERTIME_REQUEST_VIEW) goi duoc. */
export async function fetchPendingOvertimeRequests(params: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<OvertimeRequest>> {
  const { data } = await apiClient.get<PaginatedResponse<OvertimeRequest>>('/overtime-requests', {
    params: { status: 'PENDING', ...params },
  });
  return data;
}

export async function approveOvertimeRequest(id: string, decisionNote?: string): Promise<OvertimeRequest> {
  const { data } = await apiClient.patch<OvertimeRequest>(`/overtime-requests/${id}/approve`, { decisionNote });
  return data;
}

export async function rejectOvertimeRequest(id: string, decisionNote?: string): Promise<OvertimeRequest> {
  const { data } = await apiClient.patch<OvertimeRequest>(`/overtime-requests/${id}/reject`, { decisionNote });
  return data;
}

export interface CalendarEventPayload {
  title: string;
  description?: string;
  type: CalendarEventType;
  startDate: string;
  endDate?: string;
}

// 03/10/2026: Lich cong ty - chuyen tu features/admin/{api,hooks}.ts sang day cung voi
// CompanyCalendar.tsx/CalendarEventModal.tsx (features/hrm/components/) - tinh nang nay gio mo cho
// MOI thanh vien to chuc xem, khong con rieng khu vuc Quan tri. GET khong phan trang - xem chu
// thich tai CalendarEventQueryDto (hrm-service) - tra ve TOAN BO muc lich chong lan voi khoang
// [startDate, endDate] dang xem. Quyen thuc su (xem/tao EVENT cho moi nguoi, tao HOLIDAY/sua/xoa
// can CALENDAR_MANAGE hoac la nguoi tao) do backend thuc thi - xem CompanyCalendar.tsx ve cach FE
// chi an/hien UI tuong ung.
export async function fetchCalendarEvents(params: { startDate?: string; endDate?: string } = {}): Promise<CalendarEvent[]> {
  const { data } = await apiClient.get<CalendarEvent[]>('/calendar-events', { params });
  return data;
}

export async function createCalendarEvent(payload: CalendarEventPayload): Promise<CalendarEvent> {
  const { data } = await apiClient.post<CalendarEvent>('/calendar-events', payload);
  return data;
}

export async function updateCalendarEvent(id: string, payload: Partial<CalendarEventPayload>): Promise<CalendarEvent> {
  const { data } = await apiClient.patch<CalendarEvent>(`/calendar-events/${id}`, payload);
  return data;
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  await apiClient.delete(`/calendar-events/${id}`);
}

// 04/11/2026: dieu chinh so du phep (chi them, khong sua/xoa) - quyen ORG_MANAGE.
export interface CreateLeaveAdjustmentPayload {
  userId: string;
  year: number;
  days: number;
  note: string;
}

export async function createLeaveAdjustment(payload: CreateLeaveAdjustmentPayload): Promise<LeaveBalanceAdjustment> {
  const { data } = await apiClient.post<LeaveBalanceAdjustment>('/leave-requests/balance-adjustments', payload);
  return data;
}

export async function fetchLeaveAdjustments(userId: string, year: number): Promise<LeaveBalanceAdjustment[]> {
  const { data } = await apiClient.get<LeaveBalanceAdjustment[] | PaginatedResponse<LeaveBalanceAdjustment>>(
    '/leave-requests/balance-adjustments',
    { params: { userId, year } },
  );
  // Gia dinh hop dong: mang tran hoac dang phan trang { data } - chap nhan ca hai.
  return Array.isArray(data) ? data : data.data;
}

// 04/11/2026: lich lam viec va so ngay lam viec theo lich cong ty (module work-calendar).
export interface WorkingDaysResult {
  workingDays: number;
  holidays: { date: string; title: string }[];
}

export async function fetchWorkingDays(startDate: string, endDate: string): Promise<WorkingDaysResult> {
  const { data } = await apiClient.get<WorkingDaysResult>('/work-calendar/working-days', { params: { startDate, endDate } });
  return data;
}

export async function fetchWorkSchedule(): Promise<WorkSchedule> {
  const { data } = await apiClient.get<WorkSchedule>('/work-calendar/schedule');
  return data;
}

export async function updateWorkSchedule(payload: WorkSchedule): Promise<WorkSchedule> {
  const { data } = await apiClient.put<WorkSchedule>('/work-calendar/schedule', payload);
  return data;
}

// 11/12/2026: nhieu lich, ca va bang xep ca (/work-calendar/schedules|assignments|shifts|roster).
export interface ScheduleList {
  schedules: WorkScheduleItem[];
  assignments: WorkScheduleAssignment[];
}
export type SchedulePayload = WorkSchedule & { name: string };
export type ShiftPayload = Omit<WorkShift, 'id'>;
/** shiftId: id ca, null = nghi, 'DEFAULT' = bo xep (theo lich). */
export type RosterChange = { userId: string; workDate: string; shiftId: string | null | 'DEFAULT' };

export const rosterApi = {
  schedules: () => apiClient.get<ScheduleList>('/work-calendar/schedules').then((res) => res.data),
  createSchedule: (payload: SchedulePayload) => apiClient.post<ScheduleList>('/work-calendar/schedules', payload).then((res) => res.data),
  updateSchedule: (id: string, payload: SchedulePayload) => apiClient.patch<ScheduleList>(`/work-calendar/schedules/${id}`, payload).then((res) => res.data),
  setDefault: (id: string) => apiClient.post<ScheduleList>(`/work-calendar/schedules/${id}/default`).then((res) => res.data),
  deleteSchedule: (id: string) => apiClient.delete<ScheduleList>(`/work-calendar/schedules/${id}`).then((res) => res.data),
  assign: (payload: { targetType: 'DEPARTMENT' | 'USER'; targetId: string; scheduleId: string | null }) =>
    apiClient.put<ScheduleList>('/work-calendar/assignments', payload).then((res) => res.data),
  shifts: () => apiClient.get<WorkShift[]>('/work-calendar/shifts').then((res) => res.data),
  createShift: (payload: ShiftPayload) => apiClient.post<WorkShift>('/work-calendar/shifts', payload).then((res) => res.data),
  updateShift: (id: string, payload: Partial<ShiftPayload>) => apiClient.patch<WorkShift>(`/work-calendar/shifts/${id}`, payload).then((res) => res.data),
  deleteShift: (id: string) => apiClient.delete(`/work-calendar/shifts/${id}`).then(() => undefined),
  roster: (from: string, to: string, onlySelf = false) =>
    apiClient.get<RosterEntry[]>(onlySelf ? '/work-calendar/roster/me' : '/work-calendar/roster', { params: { from, to } }).then((res) => res.data),
  saveRoster: (entries: RosterChange[]) => apiClient.put<{ saved: number }>('/work-calendar/roster', { entries }).then((res) => res.data),
};

// 04/11/2026: bang cong va ky cong do may chu tinh (module timesheets). Giao dien khong tu tinh nua.
export async function fetchTimesheet(month: string): Promise<TimesheetMonth> {
  const { data } = await apiClient.get<TimesheetMonth>('/timesheets', { params: { month } });
  return data;
}

export async function fetchTimesheetUser(userId: string, month: string): Promise<TimesheetUserDetail> {
  const { data } = await apiClient.get<TimesheetUserDetail>(`/timesheets/users/${userId}`, { params: { month } });
  return data;
}

export interface UpsertTimesheetEntryPayload {
  userId: string;
  workDate: string;
  symbol: TimesheetSymbol;
  note: string;
}

export async function upsertTimesheetEntry(payload: UpsertTimesheetEntryPayload): Promise<TimesheetDay> {
  const { data } = await apiClient.put<TimesheetDay>('/timesheets/entries', payload);
  return data;
}

export async function deleteTimesheetEntry(userId: string, workDate: string): Promise<void> {
  await apiClient.delete(`/timesheets/entries/${userId}/${workDate}`);
}

export async function lockTimesheetPeriod(month: string, force = false): Promise<void> {
  await apiClient.post(`/timesheets/${month}/lock`, { force });
}

export async function unlockTimesheetPeriod(month: string, reason: string): Promise<void> {
  await apiClient.post(`/timesheets/${month}/unlock`, { reason });
}

export async function fetchTimesheetExceptions(params: {
  month: string;
  type?: TimesheetExceptionType;
  page?: number;
  limit?: number;
}): Promise<TimesheetExceptions> {
  const { data } = await apiClient.get<TimesheetExceptions>('/timesheets/exceptions', { params });
  return data;
}

/**
 * 04/11/2026: khoa ky ma con don dang cho -> may chu tra 409 TIMESHEET_PERIOD_HAS_PENDING kem
 * `errorParams: { leave, overtime, adjustment }` (AllExceptionsFilter chi chuyen tiep errorCode,
 * errorParams, details). Tra ve so don de giao dien hoi xac nhan `force`, hoac null neu loi khong
 * phai truong hop nay.
 */
export function extractPendingConflict(error: unknown): TimesheetPending | null {
  if (!isAxiosError(error) || error.response?.status !== 409) return null;
  const data = error.response.data as { errorCode?: string; errorParams?: Partial<TimesheetPending> } | undefined;
  if (data?.errorCode !== 'TIMESHEET_PERIOD_HAS_PENDING') return null;
  return {
    leave: Number(data.errorParams?.leave ?? 0),
    overtime: Number(data.errorParams?.overtime ?? 0),
    adjustment: Number(data.errorParams?.adjustment ?? 0),
  };
}
