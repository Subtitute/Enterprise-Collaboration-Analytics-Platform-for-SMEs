import type { LeaveRequest, LeaveRequestStatus } from '@/types';
import { calculateWorkingDays, formatDate } from '@/lib/utils';

export function LeaveTypeBadge({ rawType, label }: { rawType: string | null; label: string | null }) {
  if (!label) return null;
  // §4 Badge loại nghỉ: h22, padding 2x8, radius 2 (rounded-[2px]), font 11/600, dot 4px cùng màu chữ
  // ANNUAL: accent-soft #E4EFEE, accent #0E5E5E
  // SICK: warning-soft #FBEEE0, warning #B45309
  // UNPAID: bg-subtle #FAF9F6, text-secondary #5C5A55
  let bgClass = 'bg-[#FAF9F6] text-[#5C5A55]';
  let dotClass = 'bg-[#5C5A55]';

  const typeUpper = (rawType || '').toUpperCase();
  if (typeUpper === 'ANNUAL' || label.includes('năm') || label.includes('Annual') || label.includes('有給')) { // i18n-lint-ignore - gia tri SO KHOP du lieu, khong phai text hien thi
    bgClass = 'bg-[#E4EFEE] text-[#0E5E5E]';
    dotClass = 'bg-[#0E5E5E]';
  } else if (typeUpper === 'SICK' || label.includes('ốm') || label.includes('Sick') || label.includes('病気')) { // i18n-lint-ignore - gia tri SO KHOP du lieu, khong phai text hien thi
    bgClass = 'bg-[#FBEEE0] text-[#B45309]';
    dotClass = 'bg-[#B45309]';
  }

  return (
    <span className={`inline-flex items-center gap-1.5 h-[22px] px-2 rounded-[2px] text-[11px] font-semibold shrink-0 ${bgClass}`}>
      <span className={`h-1 w-1 rounded-full shrink-0 ${dotClass}`} />
      <span>{label}</span>
    </span>
  );
}

export function LeaveStatusBadge({ status, label }: { status: LeaveRequestStatus; label: string }) {
  // §5 Badge trạng thái: h22, padding 2x8, radius 2, font 11/600
  // APPROVED: success-soft #E6F1E9, success #2F6F44
  // REJECTED: error-soft #F8E5E3, error #B3261E
  // PENDING: info-soft #E4EEF5, info #1E5A8A
  let styleClass = 'bg-[#E4EEF5] text-[#1E5A8A]';
  if (status === 'APPROVED') {
    styleClass = 'bg-[#E6F1E9] text-[#2F6F44]';
  } else if (status === 'REJECTED') {
    styleClass = 'bg-[#F8E5E3] text-[#B3261E]';
  } else if (status === 'CANCELLED') {
    // 10/12/2026: don tu huy - mau trung tinh, khong lan voi "Tu choi".
    styleClass = 'bg-bg-subtle text-text-secondary';
  }

  return (
    <span className={`inline-flex items-center justify-center h-[22px] px-2 rounded-[2px] text-[11px] font-semibold shrink-0 ${styleClass}`}>
      {label}
    </span>
  );
}

/** Tách loại nghỉ phép và lý do thực tế từ chuỗi reason đã lưu (hỗ trợ cả key enum ANNUAL/SICK/UNPAID và text cũ).
 *  03/10/2026: export de LeaveRequestDetailPage.tsx tai su dung (tranh chep lai y het logic nay). */
export function parseLeaveReason(rawReason: string | undefined | null, t: (key: string, options?: any) => string) {
  if (!rawReason) return { rawType: null, leaveType: null, cleanReason: '' };
  const match = rawReason.match(/^\[(.*?)\]\s*(.*)$/);
  if (match) {
    const rawType = match[1];
    // Nếu là mã type (ANNUAL, SICK, UNPAID)
    if (rawType === 'ANNUAL' || rawType === 'SICK' || rawType === 'UNPAID') {
      return {
        rawType,
        leaveType: t(`hrm:newLeaveRequestModal.types.${rawType}`),
        cleanReason: match[2],
      };
    }
    let translatedType = rawType;
    if (rawType.includes('Nghỉ phép năm') || rawType.includes('Annual leave') || rawType.includes('年次有給休暇')) { // i18n-lint-ignore - gia tri SO KHOP du lieu, khong phai text hien thi
      translatedType = t('hrm:newLeaveRequestModal.types.ANNUAL');
    } else if (rawType.includes('Nghỉ ốm') || rawType.includes('Sick leave') || rawType.includes('病気休暇')) { // i18n-lint-ignore - gia tri SO KHOP du lieu, khong phai text hien thi
      translatedType = t('hrm:newLeaveRequestModal.types.SICK');
    } else if (rawType.includes('Nghỉ việc riêng') || rawType.includes('Personal leave') || rawType.includes('私用休暇')) { // i18n-lint-ignore - gia tri SO KHOP du lieu, khong phai text hien thi
      translatedType = t('hrm:newLeaveRequestModal.types.UNPAID');
    }
    return {
      rawType,
      leaveType: translatedType,
      cleanReason: match[2],
    };
  }
  return {
    rawType: null,
    leaveType: null,
    cleanReason: rawReason,
  };
}


/**
 * 04/11/2026: uu tien `leaveType` do may chu tra ve; parseLeaveReason() chi la duong lui cho don cu
 * (loai nam trong tien to cua reason). Tien to khong bao gio hien cho nguoi dung (cleanReason da cat).
 */
export function getLeaveDisplay(
  request: Pick<LeaveRequest, 'leaveType' | 'reason'>,
  t: (key: string, options?: any) => string,
) {
  const parsed = parseLeaveReason(request.reason, t);
  if (!request.leaveType) return parsed;
  return {
    rawType: request.leaveType as string | null,
    leaveType: t(`hrm:newLeaveRequestModal.types.${request.leaveType}`) as string | null,
    cleanReason: parsed.cleanReason,
  };
}

/** 04/11/2026: so ngay lam viec theo lich cong ty do may chu tinh; thieu (don cu/API cu) thi lui ve dem thu 2-6. */
export function getLeaveWorkingDays(request: Pick<LeaveRequest, 'workingDays' | 'startDate' | 'endDate'>): number {
  return request.workingDays ?? calculateWorkingDays(request.startDate, request.endDate);
}

/** 10/12/2026: khoang nghi kem nua ngay, vd "Chiều 14/12/2026 – Sáng 16/12/2026", "Sáng 15/12/2026". */
export function formatLeaveRange(request: Pick<LeaveRequest, 'startDate' | 'endDate' | 'startAfternoon' | 'endMorning'>, t: (key: string, options?: Record<string, unknown>) => string): string {
  const start = formatDate(request.startDate);
  const end = formatDate(request.endDate);
  if (request.startDate === request.endDate) {
    if (request.endMorning) return t('hrm:leaveRange.morningOf', { date: start });
    if (request.startAfternoon) return t('hrm:leaveRange.afternoonOf', { date: start });
    return start;
  }
  const from = request.startAfternoon ? t('hrm:leaveRange.afternoonOf', { date: start }) : start;
  const to = request.endMorning ? t('hrm:leaveRange.morningOf', { date: end }) : end;
  return `${from} – ${to}`;
}
