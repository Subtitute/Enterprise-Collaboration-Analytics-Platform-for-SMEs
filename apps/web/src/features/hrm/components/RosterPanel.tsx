import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { CustomFilterSelect } from '@/components/ui/CustomFilterSelect';
import { QueryState } from '@/components/ui/QueryState';
import { cn } from '@/lib/utils';
import type { Department, User } from '@/types';
import { rosterApi } from '../api';
import type { RosterChange } from '../api';
import { useRosterAction, useRosterQuery, useShiftsQuery } from '../hooks';
import { displayUserName } from './timesheet-shared';
import { WorkScheduleModal } from './WorkScheduleModal';

/** Cong/tru ngay tren chuoi 'YYYY-MM-DD' theo UTC (khong lech mui gio). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function mondayOf(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((dow + 6) % 7));
}

const OFF = 'OFF';

/**
 * 11/12/2026: bang xep ca theo tuan - moi o la 1 nguoi x 1 ngay: "theo lich" (khong xep), 1 ca, hoac "nghi". Nguoi
 * duyet cong (ATTENDANCE_ADJUSTMENT_APPROVE) sua cho nguoi trong pham vi; nguoi chi co quyen xem thi chi doc.
 * Luu 1 lan cho moi o da doi; thang da khoa ky cong bi may chu chan.
 */
export function RosterPanel({ users, departments, today, canEdit, canManage }: { users: User[]; departments: Department[]; today: string; canEdit: boolean; canManage: boolean }) {
  const { t } = useTranslation();
  const [weekStart, setWeekStart] = useState(() => mondayOf(today));
  const [deptId, setDeptId] = useState('all');
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const rosterQuery = useRosterQuery(days[0], days[6]);
  const shiftsQuery = useShiftsQuery();
  const shifts = shiftsQuery.data ?? [];
  const save = useRosterAction((entries: RosterChange[]) => rosterApi.saveRoster(entries));

  const stored = useMemo(() => {
    const map: Record<string, string> = {};
    for (const entry of rosterQuery.data ?? []) map[`${entry.userId}|${entry.workDate}`] = entry.shiftId ?? OFF;
    return map;
  }, [rosterQuery.data]);

  const rows = useMemo(
    () =>
      users
        .filter((u) => deptId === 'all' || u.departmentId === deptId)
        .map((u) => ({ id: u.id, name: displayUserName(u, u.id.slice(0, 8)) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    [users, deptId],
  );

  const dirty = Object.entries(changes).filter(([key, value]) => (stored[key] ?? '') !== value);
  const shiftCode = (id: string) => shifts.find((s) => s.id === id)?.code ?? '?';
  const options = [
    { value: '', label: '—' },
    { value: OFF, label: t('hrm:roster.off') },
    ...shifts.filter((s) => s.isActive).map((s) => ({ value: s.id, label: `${s.code} · ${s.startTime}–${s.endTime}` })),
  ];

  function moveWeek(offset: number) {
    setWeekStart((prev) => addDays(prev, offset * 7));
    setChanges({});
  }

  function submit() {
    const entries: RosterChange[] = dirty.map(([key, value]) => {
      const [userId, workDate] = key.split('|');
      return { userId, workDate, shiftId: value === '' ? 'DEFAULT' : value === OFF ? null : value };
    });
    save.mutate(entries, { onSuccess: () => setChanges({}) });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => moveWeek(-1)} aria-label={t('hrm:roster.prevWeek')}>‹</Button>
        <span className="min-w-[170px] text-center text-[13px] font-medium tabular-nums">
          {days[0].split('-').reverse().join('/')} – {days[6].split('-').reverse().join('/')}
        </span>
        <Button variant="outline" size="sm" onClick={() => moveWeek(1)} aria-label={t('hrm:roster.nextWeek')}>›</Button>
        <Button variant="ghost" size="sm" onClick={() => { setWeekStart(mondayOf(today)); setChanges({}); }}>{t('hrm:roster.thisWeek')}</Button>
        <div className="w-56">
          <CustomFilterSelect
            value={deptId}
            options={[{ value: 'all', label: t('hrm:roster.allDepartments') }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
            onChange={setDeptId}
            ariaLabel={t('hrm:roster.allDepartments')}
          />
        </div>
        <div className="ml-auto flex gap-2">
          {canManage && <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>{t('hrm:workSchedule.openButton')}</Button>}
          {canEdit && (
            <>
              <Button variant="ghost" size="sm" disabled={dirty.length === 0} onClick={() => setChanges({})}>{t('hrm:roster.reset')}</Button>
              <Button size="sm" disabled={dirty.length === 0} isLoading={save.isPending} onClick={submit}>
                {t('hrm:roster.save', { count: dirty.length })}
              </Button>
            </>
          )}
        </div>
      </div>
      <p className="text-[12px] text-text-secondary">{t('hrm:roster.hint')}</p>

      <QueryState isLoading={rosterQuery.isLoading || shiftsQuery.isLoading} isError={rosterQuery.isError || shiftsQuery.isError} onRetry={() => rosterQuery.refetch()}>
        {shifts.length === 0 ? (
          <p className="text-[13px] text-text-tertiary">{t('hrm:roster.noShifts')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead className="text-text-secondary">
                <tr>
                  <th className="sticky left-0 bg-surface px-2 py-1.5 text-left font-medium">{t('hrm:roster.employee')}</th>
                  {days.map((day, idx) => (
                    <th key={day} className={cn('px-1 py-1.5 text-center font-medium', day === today && 'text-text-primary')}>
                      <div>{t(`common:datePicker.weekDays.${idx}`)}</div>
                      <div className="font-mono text-[11px] font-normal">{day.slice(8)}/{day.slice(5, 7)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="sticky left-0 bg-surface px-2 py-1 text-[13px]">{row.name}</td>
                    {days.map((day) => {
                      const key = `${row.id}|${day}`;
                      const value = changes[key] ?? stored[key] ?? '';
                      const changed = (stored[key] ?? '') !== value;
                      return (
                        <td key={day} className="px-1 py-1 text-center">
                          {canEdit ? (
                            <select
                              value={value}
                              onChange={(e) => setChanges((prev) => ({ ...prev, [key]: e.target.value }))}
                              aria-label={`${row.name} ${day}`}
                              className={cn(
                                'h-7 w-[84px] rounded-radius-sm border px-1 text-[12px] cursor-pointer',
                                changed ? 'border-warning bg-warning-soft' : value === OFF ? 'border-border-subtle bg-bg-muted' : value ? 'border-border-strong bg-white font-semibold' : 'border-border-subtle bg-white text-text-tertiary',
                              )}
                            >
                              {options.map((o) => (
                                <option key={o.value} value={o.value}>{o.value && o.value !== OFF ? o.label.split(' · ')[0] : o.label}</option>
                              ))}
                            </select>
                          ) : (
                            <span className={cn('font-mono', !value && 'text-text-tertiary')}>{value === OFF ? t('hrm:roster.off') : value ? shiftCode(value) : '—'}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {shifts.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-[11px] text-text-secondary">
            {shifts.map((s) => (
              <span key={s.id} className={cn(!s.isActive && 'line-through')}>
                <b className="font-mono">{s.code}</b> {s.name} {s.startTime}–{s.endTime}
              </span>
            ))}
            <span>— {t('hrm:roster.bySchedule')}</span>
          </div>
        )}
      </QueryState>
      {canManage && <WorkScheduleModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
