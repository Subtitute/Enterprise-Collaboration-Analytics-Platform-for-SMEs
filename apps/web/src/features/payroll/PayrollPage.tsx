import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField, Input } from '@/components/ui/Input';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { PERMISSIONS } from '@/constants/permissions';
import { useUserNameMap } from '@/hooks/useOrgUsers';
import { formatDateTime } from '@/lib/utils';
import { usePermissions } from '@/stores/auth.store';
import { payrollApi, type Payslip, type PayrollRunDetail } from './api';
import { KEYS, useAction, useMyPayslips, usePayrollRun, usePayrollRuns } from './hooks';
import { PayrollSettings } from './PayrollSettings';
import { PageHeader, PayslipView, PeopleOpsNav, Section, StatusBadge, useMoney } from './shared';

/** 10/12/2026: trang Luong - phieu luong cua toi (moi nguoi), ky luong va cau hinh (PAYROLL_VIEW). */
export function PayrollPage() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const canView = permissions.includes(PERMISSIONS.PAYROLL_VIEW);
  const [tab, setTab] = useState('mine');
  const tabs = [
    { value: 'mine', label: t('payroll:tabs.mine') },
    ...(canView ? [{ value: 'runs', label: t('payroll:tabs.runs') }, { value: 'settings', label: t('payroll:tabs.settings') }] : []),
  ];
  return (
    <div className="space-y-5">
      <PageHeader title={t('payroll:page.title')} subtitle={t('payroll:page.subtitle')} />
      <PeopleOpsNav />
      {tabs.length > 1 && <Tabs tabs={tabs} value={tab} onChange={setTab} />}
      {tab === 'mine' && <MyPayslips />}
      {tab === 'runs' && canView && <PayrollRuns canManage={permissions.includes(PERMISSIONS.PAYROLL_MANAGE)} />}
      {tab === 'settings' && canView && <PayrollSettings canManage={permissions.includes(PERMISSIONS.PAYROLL_MANAGE)} />}
    </div>
  );
}

function MyPayslips() {
  const { t } = useTranslation();
  const money = useMoney();
  const query = useMyPayslips();
  const [picked, setSelected] = useState<Payslip | null>(null);
  const payslips = query.data ?? [];
  // Mac dinh mo phieu moi nhat; khong dong bo bang useEffect de tranh render thua.
  const selected = picked ?? payslips[0] ?? null;
  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
      {payslips.length === 0 ? (
        <EmptyState title={t('payroll:mine.emptyTitle')} description={t('payroll:mine.emptyDescription')} />
      ) : (
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <Section title={t('payroll:mine.listTitle')}>
            <ul className="space-y-1 lg:w-56">
              {payslips.map((payslip) => (
                <li key={payslip.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(payslip)}
                    className={`flex w-full justify-between rounded-radius-sm px-3 py-2 text-left text-[13px] ${selected?.id === payslip.id ? 'bg-accent-soft text-accent' : 'hover:bg-bg-subtle'}`}
                  >
                    <span>{payslip.month}</span>
                    <span className="font-mono">{money(payslip.net)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
          {selected && (
            <div className="min-w-0 flex-1">
              <Section title={t('payroll:mine.detailTitle', { month: selected.month })}>
                <PayslipView payslip={selected} />
              </Section>
            </div>
          )}
        </div>
      )}
    </QueryState>
  );
}

function previousMonth(): string {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  now.setUTCDate(1);
  now.setUTCMonth(now.getUTCMonth() - 1);
  return now.toISOString().slice(0, 7);
}

function PayrollRuns({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const money = useMoney();
  const runsQuery = usePayrollRuns();
  const [month, setMonth] = useState(previousMonth);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const create = useAction((value: string) => payrollApi.createRun(value), [KEYS.payroll], 'payroll:runs.created');
  const runs = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);
  useEffect(() => {
    if (!selectedId && runs.length) setSelectedId(runs[0].id);
  }, [runs, selectedId]);

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <div className="space-y-5 lg:w-72">
        {canManage && (
          <Section title={t('payroll:runs.createTitle')}>
            <div className="flex gap-2">
              <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={t('payroll:runs.month')} />
              <Button isLoading={create.isPending} disabled={!month} onClick={() => create.mutate(month, { onSuccess: (run) => setSelectedId((run as { id: string }).id) })}>
                {t('payroll:runs.calculate')}
              </Button>
            </div>
            <p className="text-[12px] text-text-secondary">{t('payroll:runs.createHint')}</p>
          </Section>
        )}
        <Section title={t('payroll:runs.listTitle')}>
          <QueryState isLoading={runsQuery.isLoading} isError={runsQuery.isError} onRetry={() => runsQuery.refetch()}>
            {runs.length === 0 ? (
              <p className="text-[13px] text-text-secondary">{t('payroll:runs.empty')}</p>
            ) : (
              <ul className="space-y-1">
                {runs.map((run) => (
                  <li key={run.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(run.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-radius-sm px-3 py-2 text-left text-[13px] ${selectedId === run.id ? 'bg-accent-soft' : 'hover:bg-bg-subtle'}`}
                    >
                      <span>{`${run.year}-${String(run.month).padStart(2, '0')}`}</span>
                      <span className="font-mono text-text-secondary">{money(run.totals.net)}</span>
                      <StatusBadge ns="runStatus" value={run.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </Section>
      </div>
      <div className="min-w-0 flex-1">{selectedId && <RunDetail id={selectedId} canManage={canManage} onDeleted={() => setSelectedId(null)} />}</div>
    </div>
  );
}

function RunDetail({ id, canManage, onDeleted }: { id: string; canManage: boolean; onDeleted: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const query = usePayrollRun(id);
  const { map: names } = useUserNameMap();
  const [confirm, setConfirm] = useState<'lock' | 'delete' | null>(null);
  const [editing, setEditing] = useState<Payslip | null>(null);
  const recalc = useAction(() => payrollApi.recalculate(id), [KEYS.payroll], 'payroll:runs.recalculated');
  const lock = useAction(() => payrollApi.lockRun(id), [KEYS.payroll], 'payroll:runs.locked');
  const remove = useAction(() => payrollApi.deleteRun(id), [KEYS.payroll], 'payroll:runs.deleted');
  const run = query.data as PayrollRunDetail | undefined;
  const draft = run?.status === 'DRAFT';

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
      {run && (
        <Section
          title={t('payroll:runs.detailTitle', { month: `${run.year}-${String(run.month).padStart(2, '0')}` })}
          action={
            canManage && draft ? (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" isLoading={recalc.isPending} onClick={() => recalc.mutate(undefined)}>
                  {t('payroll:runs.recalculate')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirm('delete')}>
                  {t('payroll:runs.delete')}
                </Button>
                <Button size="sm" onClick={() => setConfirm('lock')}>
                  {t('payroll:runs.lock')}
                </Button>
              </div>
            ) : (
              <StatusBadge ns="runStatus" value={run.status} />
            )
          }
        >
          <div className="grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4">
            {(['gross', 'deductions', 'net', 'employerCost'] as const).map((key) => (
              <div key={key} className="rounded-radius-sm bg-bg-subtle px-3 py-2">
                <div className="text-text-secondary">{t(`payroll:payslip.${key}`)}</div>
                <div className="font-mono text-[15px] font-semibold">{money(run.totals[key])}</div>
              </div>
            ))}
          </div>
          <p className="text-[12px] text-text-secondary">
            {t('payroll:runs.meta', { count: run.totals.employees, at: formatDateTime(run.lockedAt ?? run.calculatedAt) })}
          </p>
          {run.missingContractUserIds.length > 0 && (
            <p className="rounded-radius-sm bg-warning-soft px-3 py-2 text-[12px] text-text-primary">
              {t('payroll:runs.missingContracts', { names: run.missingContractUserIds.map((userId) => names[userId] ?? userId).join(', ') })}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border-subtle text-left text-text-secondary">
                  <th className="py-2 pr-3 font-medium">{t('payroll:runs.employee')}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t('payroll:payslip.workDays')}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t('payroll:payslip.gross')}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t('payroll:payslip.deductions')}</th>
                  <th className="py-2 text-right font-medium">{t('payroll:payslip.net')}</th>
                </tr>
              </thead>
              <tbody>
                {run.payslips.map((payslip) => (
                  <tr key={payslip.id} onClick={() => setEditing(payslip)} className="cursor-pointer border-b border-border-subtle last:border-0 hover:bg-bg-subtle">
                    <td className="py-2 pr-3">{names[payslip.userId] ?? payslip.userId}</td>
                    <td className="py-2 pr-3 text-right font-mono">{`${payslip.variables.NGAY_CONG ?? 0}/${payslip.variables.CONG_CHUAN ?? 0}`}</td>
                    <td className="py-2 pr-3 text-right font-mono">{money(payslip.gross)}</td>
                    <td className="py-2 pr-3 text-right font-mono">{money(payslip.deductions)}</td>
                    <td className="py-2 text-right font-mono font-semibold">{money(payslip.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
      {editing && run && (
        <PayslipModal payslip={editing} runId={run.id} name={names[editing.userId] ?? editing.userId} editable={canManage && draft} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={confirm === 'lock'}
        onClose={() => setConfirm(null)}
        onConfirm={() => lock.mutate(undefined, { onSettled: () => setConfirm(null) })}
        title={t('payroll:runs.lockConfirmTitle')}
        description={t('payroll:runs.lockConfirmDescription')}
        isLoading={lock.isPending}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        onConfirm={() => remove.mutate(undefined, { onSuccess: onDeleted, onSettled: () => setConfirm(null) })}
        title={t('payroll:runs.deleteConfirmTitle')}
        description={t('payroll:runs.deleteConfirmDescription')}
        danger
        isLoading={remove.isPending}
      />
    </QueryState>
  );
}

function PayslipModal({ payslip, runId, name, editable, onClose }: { payslip: Payslip; runId: string; name: string; editable: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [bonus, setBonus] = useState(String(payslip.manualInputs.THUONG ?? 0));
  const [other, setOther] = useState(String(payslip.manualInputs.KHAU_TRU_KHAC ?? 0));
  const [current, setCurrent] = useState(payslip);
  const save = useAction(() => payrollApi.updateInputs(runId, payslip.id, Number(bonus) || 0, Number(other) || 0), [KEYS.payroll], 'payroll:runs.inputsSaved');
  return (
    <Modal open onClose={onClose} title={name} size="lg">
      <div className="space-y-4">
        {editable && (
          <div className="flex flex-wrap items-end gap-3">
            <FormField label={t('payroll:runs.bonus')} htmlFor="ps-bonus">
              <Input id="ps-bonus" type="number" min={0} value={bonus} onChange={(e) => setBonus(e.target.value)} />
            </FormField>
            <FormField label={t('payroll:runs.otherDeduction')} htmlFor="ps-other">
              <Input id="ps-other" type="number" min={0} value={other} onChange={(e) => setOther(e.target.value)} />
            </FormField>
            <Button isLoading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: (updated) => setCurrent(updated as Payslip) })}>
              {t('payroll:common.saveAndRecalculate')}
            </Button>
          </div>
        )}
        <PayslipView payslip={current} />
      </div>
    </Modal>
  );
}
