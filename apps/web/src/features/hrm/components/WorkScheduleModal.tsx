import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/Input';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { CustomFilterSelect } from '@/components/ui/CustomFilterSelect';
import { cn } from '@/lib/utils';
import { useUserNameMap } from '@/hooks/useOrgUsers';
import { useDepartmentsQuery } from '@/features/admin/hooks';
import type { WorkScheduleAssignment, WorkScheduleItem, WorkShift } from '@/types';
import { rosterApi } from '../api';
import type { SchedulePayload, ShiftPayload } from '../api';
import { useRosterAction, useSchedulesQuery, useShiftsQuery } from '../hooks';

// 04/11/2026: thu tu hien thi T2..CN; gia tri gui di theo quy uoc may chu (0 = Chu nhat, 1 = Thu hai ... 6 = Thu bay).
const WEEKDAY_VALUES = [1, 2, 3, 4, 5, 6, 0];

/**
 * 04/11/2026: cau hinh lich lam viec cua to chuc. Chi mo duoc voi PERMISSIONS.ORG_MANAGE.
 * 11/12/2026: nhieu lich (gan theo phong ban - phong con ke thua - hoac theo tung nguoi) va danh muc ca (ca qua dem
 * duoc). Kiem tra hop le chinh nam o may chu; o day chi chan nhanh loi hien nhien.
 */
export function WorkScheduleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState('schedules');
  return (
    <Modal open={open} onClose={onClose} title={t('hrm:workSchedule.title')} size="xl">
      <Tabs
        tabs={[
          { value: 'schedules', label: t('hrm:workSchedule.tabs.schedules') },
          { value: 'shifts', label: t('hrm:workSchedule.tabs.shifts') },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="pt-4">{tab === 'schedules' ? <SchedulesTab enabled={open} /> : <ShiftsTab enabled={open} />}</div>
    </Modal>
  );
}

function SchedulesTab({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const query = useSchedulesQuery(enabled);
  const schedules = query.data?.schedules ?? [];
  const [selected, setSelected] = useState('');
  const current = selected === 'new' ? undefined : schedules.find((s) => s.id === selected) ?? schedules.find((s) => s.isDefault) ?? schedules[0];

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()} errorTitle={t('hrm:workSchedule.loadError')}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_1fr]">
        <div className="space-y-1">
          {schedules.map((schedule) => (
            <button
              key={schedule.id}
              type="button"
              onClick={() => setSelected(schedule.id)}
              className={cn(
                'w-full rounded-radius-sm border px-3 py-2 text-left text-[13px] transition-colors cursor-pointer',
                current?.id === schedule.id && selected !== 'new' ? 'border-text-primary bg-bg-subtle' : 'border-border-subtle hover:bg-bg-subtle',
              )}
            >
              <div className="font-medium text-text-primary">{schedule.name}</div>
              <div className="text-[11px] text-text-tertiary">
                {schedule.workStart}–{schedule.workEnd} · {schedule.hoursPerDay}h
                {schedule.isDefault && ` · ${t('hrm:workSchedule.default')}`}
              </div>
            </button>
          ))}
          <Button variant="outline" size="sm" className="w-full" onClick={() => setSelected('new')}>
            {t('hrm:workSchedule.newSchedule')}
          </Button>
        </div>
        <div className="space-y-5">
          <ScheduleForm
            key={selected === 'new' ? 'new' : current?.id}
            schedule={selected === 'new' ? undefined : current}
            onSaved={(list) => {
              if (selected !== 'new') return;
              const created = list.schedules.find((s) => !schedules.some((old) => old.id === s.id));
              setSelected(created?.id ?? '');
            }}
            onDeleted={() => setSelected('')}
          />
          {current && selected !== 'new' && <AssignmentList schedule={current} assignments={query.data?.assignments ?? []} />}
        </div>
      </div>
    </QueryState>
  );
}

function ScheduleForm({
  schedule,
  onSaved,
  onDeleted,
}: {
  schedule?: WorkScheduleItem;
  onSaved: (list: Awaited<ReturnType<typeof rosterApi.schedules>>) => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(schedule?.name ?? '');
  const [weekdays, setWeekdays] = useState<number[]>(schedule?.workingWeekdays ?? [1, 2, 3, 4, 5]);
  const [workStart, setWorkStart] = useState(schedule?.workStart ?? '08:30');
  const [workEnd, setWorkEnd] = useState(schedule?.workEnd ?? '17:30');
  const [lateGrace, setLateGrace] = useState(String(schedule?.lateGraceMinutes ?? 0));
  const [earlyGrace, setEarlyGrace] = useState(String(schedule?.earlyLeaveGraceMinutes ?? 0));
  const [breakMinutes, setBreakMinutes] = useState(String(schedule?.breakMinutes ?? 60));
  const [error, setError] = useState('');
  const save = useRosterAction((payload: SchedulePayload) => (schedule ? rosterApi.updateSchedule(schedule.id, payload) : rosterApi.createSchedule(payload)), 'hrm:workSchedule.saveSuccess');
  const makeDefault = useRosterAction((id: string) => rosterApi.setDefault(id), 'hrm:workSchedule.saveSuccess');
  const remove = useRosterAction((id: string) => rosterApi.deleteSchedule(id), 'hrm:workSchedule.deleted');

  useEffect(() => setError(''), [weekdays, workStart, workEnd]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const minutes = [lateGrace, earlyGrace, breakMinutes].map(Number);
    if (!name.trim()) return setError(t('hrm:workSchedule.errors.name'));
    if (weekdays.length === 0) return setError(t('hrm:workSchedule.errors.noWeekday'));
    if (!workStart || !workEnd || workEnd <= workStart) return setError(t('hrm:workSchedule.errors.timeRange'));
    if (minutes.some((m) => !Number.isInteger(m) || m < 0 || m > 240)) return setError(t('hrm:workSchedule.errors.minutes'));
    save.mutate(
      {
        name: name.trim(),
        workingWeekdays: [...weekdays].sort((a, b) => a - b),
        workStart,
        workEnd,
        lateGraceMinutes: minutes[0],
        earlyLeaveGraceMinutes: minutes[1],
        breakMinutes: minutes[2],
      },
      { onSuccess: (list) => onSaved(list as Awaited<ReturnType<typeof rosterApi.schedules>>) },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <FormField label={t('hrm:workSchedule.nameLabel')} htmlFor="ws-name" required>
        <Input id="ws-name" value={name} onChange={(e) => setName(e.target.value)} className="text-xs" />
      </FormField>
      <div className="space-y-1">
        <p className="text-[12px] font-medium text-text-secondary">{t('hrm:workSchedule.weekdaysLabel')}</p>
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAY_VALUES.map((day, idx) => {
            const active = weekdays.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                onClick={() => setWeekdays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))}
                className={cn(
                  'h-9 rounded-radius-sm border text-[12px] font-medium transition-colors cursor-pointer',
                  active ? 'border-text-primary bg-text-primary text-white' : 'border-border-strong bg-white text-text-secondary hover:bg-bg-subtle',
                )}
              >
                {t(`common:datePicker.weekDays.${idx}`)}
              </button>
            );
          })}
        </div>
      </div>
      {/* 04/11/2026: nhan dai xuong 2 dong khong lam lech o nhap cung hang. */}
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-5">
        <FormField label={t('hrm:workSchedule.workStartLabel')} htmlFor="ws-start">
          <Input id="ws-start" type="time" value={workStart} onChange={(e) => setWorkStart(e.target.value)} className="text-xs" />
        </FormField>
        <FormField label={t('hrm:workSchedule.workEndLabel')} htmlFor="ws-end">
          <Input id="ws-end" type="time" value={workEnd} onChange={(e) => setWorkEnd(e.target.value)} className="text-xs" />
        </FormField>
        <FormField label={t('hrm:workSchedule.lateGraceLabel')} htmlFor="ws-late">
          <Input id="ws-late" type="number" min={0} max={240} value={lateGrace} onChange={(e) => setLateGrace(e.target.value)} className="text-xs" />
        </FormField>
        <FormField label={t('hrm:workSchedule.earlyGraceLabel')} htmlFor="ws-early">
          <Input id="ws-early" type="number" min={0} max={240} value={earlyGrace} onChange={(e) => setEarlyGrace(e.target.value)} className="text-xs" />
        </FormField>
        <FormField label={t('hrm:workSchedule.breakLabel')} htmlFor="ws-break">
          <Input id="ws-break" type="number" min={0} max={240} value={breakMinutes} onChange={(e) => setBreakMinutes(e.target.value)} className="text-xs" />
        </FormField>
      </div>
      {error && <p className="text-[12px] text-danger">{error}</p>}
      <p className="text-[11px] text-text-tertiary">{schedule?.isDefault ? t('hrm:workSchedule.defaultHint') : t('hrm:workSchedule.hint')}</p>
      <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-3">
        {schedule && !schedule.isDefault && (
          <>
            <Button type="button" variant="outline" size="sm" isLoading={remove.isPending} onClick={() => window.confirm(t('hrm:workSchedule.confirmDelete')) && remove.mutate(schedule.id, { onSuccess: onDeleted })}>
              {t('hrm:workSchedule.delete')}
            </Button>
            <Button type="button" variant="outline" size="sm" isLoading={makeDefault.isPending} onClick={() => makeDefault.mutate(schedule.id)}>
              {t('hrm:workSchedule.makeDefault')}
            </Button>
          </>
        )}
        <Button type="submit" size="sm" isLoading={save.isPending}>
          {t('common:actions.save')}
        </Button>
      </div>
    </form>
  );
}

/** 11/12/2026: phong ban/nhan vien dang ap lich nay; gan cho nguoi uu tien hon gan cho phong, phong con ke thua phong cha. */
function AssignmentList({ schedule, assignments }: { schedule: WorkScheduleItem; assignments: WorkScheduleAssignment[] }) {
  const { t } = useTranslation();
  const departmentsData = useDepartmentsQuery().data;
  const departments = useMemo(() => departmentsData ?? [], [departmentsData]);
  const { users } = useUserNameMap();
  const [targetType, setTargetType] = useState<'DEPARTMENT' | 'USER'>('DEPARTMENT');
  const [targetId, setTargetId] = useState('');
  const assign = useRosterAction((payload: { targetType: 'DEPARTMENT' | 'USER'; targetId: string; scheduleId: string | null }) => rosterApi.assign(payload), 'hrm:workSchedule.assigned');
  const nameOf = (a: WorkScheduleAssignment) =>
    (a.targetType === 'DEPARTMENT' ? departments.find((d) => d.id === a.targetId)?.name : users.find((u) => u.id === a.targetId)?.fullName) ?? a.targetId.slice(0, 8);
  const mine = assignments.filter((a) => a.scheduleId === schedule.id);
  const options = useMemo(
    () => (targetType === 'DEPARTMENT' ? departments.map((d) => ({ value: d.id, label: d.name })) : users.map((u) => ({ value: u.id, label: u.fullName }))),
    [targetType, departments, users],
  );

  return (
    <div className="space-y-2 border-t border-border-subtle pt-3">
      <p className="text-[13px] font-medium text-text-primary">{t('hrm:workSchedule.appliesTo')}</p>
      {schedule.isDefault && <p className="text-[12px] text-text-tertiary">{t('hrm:workSchedule.defaultAppliesHint')}</p>}
      {mine.length > 0 && (
        <ul className="divide-y divide-border-subtle text-[13px]">
          {mine.map((a) => (
            <li key={`${a.targetType}-${a.targetId}`} className="flex items-center justify-between py-1.5">
              <span>
                <span className="mr-2 text-[11px] text-text-tertiary">{t(`hrm:workSchedule.target.${a.targetType}`)}</span>
                {nameOf(a)}
              </span>
              <Button variant="ghost" size="sm" isLoading={assign.isPending} onClick={() => assign.mutate({ targetType: a.targetType, targetId: a.targetId, scheduleId: null })}>
                {t('hrm:workSchedule.unassign')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-36">
          <CustomFilterSelect
          value={targetType}
          options={[
            { value: 'DEPARTMENT', label: t('hrm:workSchedule.target.DEPARTMENT') },
            { value: 'USER', label: t('hrm:workSchedule.target.USER') },
          ]}
          onChange={(value) => {
            setTargetType(value as 'DEPARTMENT' | 'USER');
            setTargetId('');
          }}
          ariaLabel={t('hrm:workSchedule.targetType')}
          />
        </div>
        <div className="w-72">
          <CustomFilterSelect
            value={targetId}
            options={[{ value: '', label: t('hrm:workSchedule.chooseTarget') }, ...options]}
            onChange={setTargetId}
            ariaLabel={t('hrm:workSchedule.chooseTarget')}
          />
        </div>
        <Button size="sm" disabled={!targetId} isLoading={assign.isPending} onClick={() => assign.mutate({ targetType, targetId, scheduleId: schedule.id }, { onSuccess: () => setTargetId('') })}>
          {t('hrm:workSchedule.assign')}
        </Button>
      </div>
    </div>
  );
}

const EMPTY_SHIFT: ShiftPayload = { name: '', code: '', startTime: '08:00', endTime: '17:00', breakMinutes: 60, lateGraceMinutes: 0, earlyLeaveGraceMinutes: 0, isActive: true };

function ShiftsTab({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const query = useShiftsQuery(enabled);
  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
      <p className="mb-3 text-[12px] text-text-secondary">{t('hrm:workSchedule.shiftsHint')}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="text-left text-text-secondary">
            <tr>
              {(['code', 'name', 'startTime', 'endTime', 'breakMinutes', 'lateGraceMinutes', 'earlyLeaveGraceMinutes', 'isActive'] as const).map((key) => (
                <th key={key} className="px-1.5 py-1.5 text-[12px] font-medium">{t(`hrm:workSchedule.shift.${key}`)}</th>
              ))}
              <th className="px-1.5 py-1.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {(query.data ?? []).map((shift) => (
              <ShiftRow key={`${shift.id}-${shift.code}-${shift.startTime}-${shift.endTime}-${shift.isActive}`} shift={shift} />
            ))}
            <ShiftRow key={`new-${query.data?.length ?? 0}`} />
          </tbody>
        </table>
      </div>
    </QueryState>
  );
}

function ShiftRow({ shift }: { shift?: WorkShift }) {
  const { t } = useTranslation();
  const [form, setForm] = useState<ShiftPayload>(shift ? { ...shift } : EMPTY_SHIFT);
  const save = useRosterAction((payload: ShiftPayload) => (shift ? rosterApi.updateShift(shift.id, payload) : rosterApi.createShift(payload)), 'hrm:workSchedule.shiftSaved');
  const remove = useRosterAction((id: string) => rosterApi.deleteShift(id), 'hrm:workSchedule.shiftDeleted');
  const set = <K extends keyof ShiftPayload>(key: K, value: ShiftPayload[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const overnight = form.endTime <= form.startTime;
  const valid = form.code.trim() && form.name.trim() && form.startTime && form.endTime && form.startTime !== form.endTime;
  const num = (key: 'breakMinutes' | 'lateGraceMinutes' | 'earlyLeaveGraceMinutes') => (
    <div className="w-14">
      <Input type="number" min={0} max={240} value={String(form[key])} onChange={(e) => set(key, Number(e.target.value))} aria-label={t(`hrm:workSchedule.shift.${key}`)} className="text-xs" />
    </div>
  );

  return (
    <tr>
      <td className="px-1.5 py-1.5">
        <div className="w-14">
          <Input value={form.code} maxLength={10} onChange={(e) => set('code', e.target.value.toUpperCase())} aria-label={t('hrm:workSchedule.shift.code')} className="text-xs" />
        </div>
      </td>
      <td className="px-1.5 py-1.5">
        <div className="w-32">
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} aria-label={t('hrm:workSchedule.shift.name')} className="text-xs" />
        </div>
      </td>
      <td className="px-1.5 py-1.5">
        <div className="w-[108px]">
          <Input type="time" value={form.startTime} onChange={(e) => set('startTime', e.target.value)} aria-label={t('hrm:workSchedule.shift.startTime')} className="text-xs" />
        </div>
      </td>
      <td className="px-1.5 py-1.5">
        <div className="w-[108px]">
          <Input type="time" value={form.endTime} onChange={(e) => set('endTime', e.target.value)} aria-label={t('hrm:workSchedule.shift.endTime')} className="text-xs" />
        </div>
        {overnight && <div className="text-[10px] text-text-tertiary">{t('hrm:workSchedule.overnight')}</div>}
      </td>
      <td className="px-1.5 py-1.5">{num('breakMinutes')}</td>
      <td className="px-1.5 py-1.5">{num('lateGraceMinutes')}</td>
      <td className="px-1.5 py-1.5">{num('earlyLeaveGraceMinutes')}</td>
      <td className="px-1.5 py-1.5 text-center">
        <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} aria-label={t('hrm:workSchedule.shift.isActive')} />
      </td>
      <td className="px-1.5 py-1.5">
        <div className="flex justify-end gap-1">
          <Button size="sm" variant={shift ? 'outline' : 'primary'} disabled={!valid} isLoading={save.isPending} onClick={() => save.mutate({ ...form, code: form.code.trim(), name: form.name.trim() })}>
            {shift ? t('common:actions.save') : t('hrm:workSchedule.addShift')}
          </Button>
          {shift && (
            <Button size="sm" variant="ghost" isLoading={remove.isPending} onClick={() => window.confirm(t('hrm:workSchedule.confirmDeleteShift')) && remove.mutate(shift.id)}>
              {t('hrm:workSchedule.delete')}
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}
