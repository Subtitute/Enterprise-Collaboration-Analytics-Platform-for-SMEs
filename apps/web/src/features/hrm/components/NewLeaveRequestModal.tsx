import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/Modal';
import { FormField, Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { CustomFilterSelect } from '@/components/ui/CustomFilterSelect';
import { calculateWorkingDays, getTodayGmt7DateString } from '@/lib/utils';
import { extractErrorMessage } from '@/lib/api-client';
import { useCreateLeaveRequest, useMyLeaveBalanceQuery, useWorkingDaysQuery } from '../hooks';

export type LeaveTypeOption = 'ANNUAL' | 'SICK' | 'UNPAID';

export function NewLeaveRequestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [leaveType, setLeaveType] = useState<string>('ANNUAL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  // 10/12/2026: nghi nua ngay - ngay dau chi nghi chieu / ngay cuoi chi nghi sang (don 1 ngay: chon sang hoac chieu).
  const [startAfternoon, setStartAfternoon] = useState(false);
  const [endMorning, setEndMorning] = useState(false);
  const singleDay = !!startDate && startDate === endDate;
  const multiDay = !!startDate && !!endDate && startDate < endDate;
  const [error, setError] = useState('');
  const createLeaveRequest = useCreateLeaveRequest();

  // 04/11/2026: so ngay lam viec lay tu lich cong ty (GET /work-calendar/working-days); neu API loi/chua co
  // thi lui ve dem thu 2-6 de form van dung duoc.
  const workingDaysQuery = useWorkingDaysQuery(startDate, endDate);
  const baseWorkingDays = workingDaysQuery.data?.workingDays ?? calculateWorkingDays(startDate, endDate);
  const totalWorkingDays = Math.max(0, baseWorkingDays - (startAfternoon ? 0.5 : 0) - (endMorning ? 0.5 : 0));
  const balanceQuery = useMyLeaveBalanceQuery();
  const remainingDays = balanceQuery.data?.remainingDays;
  const exceedsBalance =
    leaveType === 'ANNUAL' && remainingDays !== undefined && totalWorkingDays > 0 && totalWorkingDays > remainingDays;
  const todayGmt7 = getTodayGmt7DateString();

  const typeOptions = [
    { value: 'ANNUAL', label: t('hrm:newLeaveRequestModal.types.ANNUAL') },
    { value: 'SICK', label: t('hrm:newLeaveRequestModal.types.SICK') },
    { value: 'UNPAID', label: t('hrm:newLeaveRequestModal.types.UNPAID') },
  ];

  function reset() {
    setLeaveType('ANNUAL');
    setStartDate('');
    setEndDate('');
    setReason('');
    setError('');
    setStartAfternoon(false);
    setEndMorning(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!startDate || !endDate) {
      setError(t('hrm:newLeaveRequestModal.errors.missingDates'));
      return;
    }
    if (startDate < todayGmt7) {
      setError(t('hrm:newLeaveRequestModal.errors.startDateInPast'));
      return;
    }
    if (endDate < startDate) {
      setError(t('hrm:newLeaveRequestModal.errors.endDateBeforeStart'));
      return;
    }
    if (!leaveType) {
      setError(t('hrm:newLeaveRequestModal.errors.missingType'));
      return;
    }
    if (!reason.trim()) {
      setError(t('hrm:newLeaveRequestModal.errors.missingReason'));
      return;
    }

    // 04/11/2026: gui leaveType rieng, khong ghep tien to vao reason nua. Loi LEAVE_* (het phep, trung don,
    // khong co ngay lam viec) hien ngay duoi o ly do, da dich theo errorCode.
    createLeaveRequest.mutate(
      { startDate, endDate, reason: reason.trim(), leaveType: leaveType as LeaveTypeOption, startAfternoon, endMorning },
      { onSuccess: handleClose, onError: (err) => setError(extractErrorMessage(err)) },
    );
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      preventCloseWhilePending={createLeaveRequest.isPending}
      title={t('hrm:newLeaveRequestModal.title')}
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <button
            type="button"
            onClick={handleClose}
            disabled={createLeaveRequest.isPending}
            className="inline-flex items-center justify-center h-9 px-4 rounded-radius-sm border border-border-strong bg-white hover:bg-bg-subtle text-[13px] font-medium text-text-primary transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50"
          >
            {t('hrm:newLeaveRequestModal.cancelButton')}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={createLeaveRequest.isPending}
            className="inline-flex items-center justify-center h-9 px-4 rounded-radius-sm bg-text-primary hover:bg-black text-white text-[13px] font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50"
          >
            {createLeaveRequest.isPending ? t('common:loading') : t('hrm:newLeaveRequestModal.submitButton')}
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* 1. Row 2 cột: Ngày bắt đầu * / Ngày kết thúc * DatePicker Module 07 */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-text-secondary mb-1" htmlFor="leave-start-date">
              {t('hrm:newLeaveRequestModal.startDateLabel')} <span className="text-[#B3261E]">*</span>
            </label>
            <DatePicker
              id="leave-start-date"
              value={startDate}
              minDate={todayGmt7}
              onChange={(val) => {
                setStartDate(val);
                setStartAfternoon(false);
                setEndMorning(false);
                if (error) setError('');
              }}
              position="bottom"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-text-secondary mb-1" htmlFor="leave-end-date">
              {t('hrm:newLeaveRequestModal.endDateLabel')} <span className="text-[#B3261E]">*</span>
            </label>
            <DatePicker
              id="leave-end-date"
              value={endDate}
              minDate={startDate || todayGmt7}
              onChange={(val) => {
                setEndDate(val);
                setStartAfternoon(false);
                setEndMorning(false);
                if (error) setError('');
              }}
              position="bottom"
              align="right"
            />
          </div>
        </div>

        {/* 10/12/2026: nghi nua ngay */}
        {singleDay && (
          <CustomFilterSelect
            value={startAfternoon ? 'AFTERNOON' : endMorning ? 'MORNING' : 'FULL'}
            options={[
              { value: 'FULL', label: t('hrm:newLeaveRequestModal.halfDay.full') },
              { value: 'MORNING', label: t('hrm:newLeaveRequestModal.halfDay.morning') },
              { value: 'AFTERNOON', label: t('hrm:newLeaveRequestModal.halfDay.afternoon') },
            ]}
            onChange={(value) => {
              setStartAfternoon(value === 'AFTERNOON');
              setEndMorning(value === 'MORNING');
            }}
            ariaLabel={t('hrm:newLeaveRequestModal.halfDay.label')}
            position="bottom"
          />
        )}
        {multiDay && (
          <div className="space-y-1.5 text-[12px] text-text-secondary">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={startAfternoon} onChange={(e) => setStartAfternoon(e.target.checked)} />
              {t('hrm:newLeaveRequestModal.halfDay.startAfternoon')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={endMorning} onChange={(e) => setEndMorning(e.target.checked)} />
              {t('hrm:newLeaveRequestModal.halfDay.endMorning')}
            </label>
          </div>
        )}

        {totalWorkingDays > 0 && (
          <div className="flex items-center gap-1.5 text-[12px] font-normal text-text-secondary">
            <span>
              • {t('hrm:newLeaveRequestModal.totalDaysPrefix')}{' '}
              <strong className="font-mono font-medium text-text-primary tabular-nums">
                {t('hrm:newLeaveRequestModal.totalDaysValue', { count: totalWorkingDays })}
              </strong>{' '}
              {t('hrm:newLeaveRequestModal.totalDaysSuffix')}
            </span>
          </div>
        )}

        {workingDaysQuery.data?.workingDays === 0 && (
          <p className="text-[12px] text-[#B3261E]">{t('hrm:newLeaveRequestModal.noWorkingDays')}</p>
        )}

        {/* 04/11/2026: so phep nam con lai, canh bao neu don vuot so du (may chu van kiem tra lai khi gui) */}
        {leaveType === 'ANNUAL' && remainingDays !== undefined && (
          <p className={`text-[12px] ${exceedsBalance ? 'text-[#B3261E]' : 'text-text-secondary'}`}>
            {exceedsBalance
              ? t('hrm:newLeaveRequestModal.exceedsBalance', { remaining: remainingDays })
              : t('hrm:newLeaveRequestModal.remainingHint', { remaining: remainingDays })}
          </p>
        )}

        {/* 2. Loại nghỉ phép *: CustomFilterSelect phẳng */}
        <div className="space-y-1">
          <label className="block text-[12px] font-medium text-text-secondary">
            {t('hrm:newLeaveRequestModal.typeLabel')} <span className="text-[#B3261E]">*</span>
          </label>
          <CustomFilterSelect
            value={leaveType}
            options={typeOptions}
            onChange={(val) => {
              setLeaveType(val);
              if (error) setError('');
            }}
            position="bottom"
          />
        </div>

        {/* 3. Lý do *: textarea min-h 80 */}
        <FormField label={t('hrm:newLeaveRequestModal.reasonLabel')} htmlFor="leave-reason" error={error} required>
          <Textarea
            id="leave-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('hrm:newLeaveRequestModal.reasonPlaceholder')}
            className="min-h-[80px]"
          />
        </FormField>
      </form>
    </Modal>
  );
}
