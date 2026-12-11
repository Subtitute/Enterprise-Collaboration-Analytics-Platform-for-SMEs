import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Checkbox, FormField, Input, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { PERMISSIONS } from '@/constants/permissions';
import { useUserNameMap } from '@/hooks/useOrgUsers';
import { formatDate, getTodayGmt7DateString } from '@/lib/utils';
import { usePermissions } from '@/stores/auth.store';
import { offboardingApi, type HandoverItem, type OffboardingRequest } from './api';
import { KEYS, useAction, useMyOffboarding, useOffboardingList } from './hooks';
import { PageHeader, PeopleOpsNav, Section, StatusBadge, useMoney } from './shared';

/**
 * 10/12/2026: nghi viec - nhan vien nop/huy don cua minh; truong phong duyet va theo doi ban giao
 * (OFFBOARDING_APPROVE); ke toan chot luong cuoi va hoan tat (PAYROLL_MANAGE).
 */
export function OffboardingPage() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const canApprove = permissions.includes(PERMISSIONS.OFFBOARDING_APPROVE);
  const canSettle = permissions.includes(PERMISSIONS.PAYROLL_MANAGE);
  const [tab, setTab] = useState('mine');
  return (
    <div className="space-y-5">
      <PageHeader title={t('payroll:offboarding.title')} subtitle={t('payroll:offboarding.subtitle')} />
      <PeopleOpsNav />
      {(canApprove || canSettle) && (
        <Tabs
          tabs={[
            { value: 'mine', label: t('payroll:offboarding.mine') },
            { value: 'manage', label: t('payroll:offboarding.manage') },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}
      {tab === 'mine' && <MyRequests />}
      {tab === 'manage' && (canApprove || canSettle) && <ManageRequests canApprove={canApprove} canSettle={canSettle} />}
    </div>
  );
}

function NoticeHint({ request }: { request: OffboardingRequest }) {
  const { t } = useTranslation();
  if (!request.notice.days) return null;
  return (
    <p className={`text-[12px] ${request.notice.shortfall ? 'text-warning' : 'text-text-secondary'}`}>
      {t(request.notice.workingDays ? 'payroll:offboarding.noticeWorking' : 'payroll:offboarding.notice', { days: request.notice.days, date: formatDate(request.notice.earliestLastDay) })}
      {request.notice.shortfall && ` ${t('payroll:offboarding.noticeShortfall')}`}
    </p>
  );
}

function MyRequests() {
  const { t } = useTranslation();
  const query = useMyOffboarding();
  const [creating, setCreating] = useState(false);
  const cancel = useAction((id: string) => offboardingApi.cancel(id), [KEYS.offboarding], 'payroll:offboarding.cancelled');
  const requests = query.data ?? [];
  const hasOpen = requests.some((request) => ['PENDING', 'HANDOVER', 'SETTLING'].includes(request.status));
  return (
    <Section title={t('payroll:offboarding.mine')} action={!hasOpen && <Button size="sm" onClick={() => setCreating(true)}>{t('payroll:offboarding.submit')}</Button>}>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {requests.length === 0 ? (
          <EmptyState title={t('payroll:offboarding.emptyMine')} plain />
        ) : (
          <ul className="space-y-3">
            {requests.map((request) => (
              <li key={request.id} className="rounded-radius-sm border border-border-subtle p-3 text-[13px] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span>{t('payroll:offboarding.lastDayValue', { date: formatDate(request.lastWorkingDate ?? request.requestedLastDay) })}</span>
                  <StatusBadge ns="offboardingStatus" value={request.status} />
                </div>
                <p className="text-text-secondary">{request.reason}</p>
                {request.decisionNote && <p className="text-text-secondary">{t('payroll:offboarding.decisionNote', { note: request.decisionNote })}</p>}
                <NoticeHint request={request} />
                {request.status === 'PENDING' && (
                  <Button variant="outline" size="sm" isLoading={cancel.isPending} onClick={() => cancel.mutate(request.id)}>
                    {t('payroll:offboarding.cancel')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      {creating && <CreateModal onClose={() => setCreating(false)} />}
    </Section>
  );
}

function CreateModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [date, setDate] = useState(getTodayGmt7DateString());
  const [reason, setReason] = useState('');
  const save = useAction(() => offboardingApi.create({ requestedLastDay: date, reason }), [KEYS.offboarding], 'payroll:offboarding.submitted');
  return (
    <Modal
      open
      onClose={onClose}
      title={t('payroll:offboarding.submit')}
      description={t('payroll:offboarding.submitHint')}
      footer={
        <Button isLoading={save.isPending} disabled={!reason.trim()} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>
          {t('payroll:offboarding.submit')}
        </Button>
      }
    >
      <div className="grid gap-3">
        <FormField label={t('payroll:offboarding.requestedLastDay')} htmlFor="ob-date">
          <Input id="ob-date" type="date" min={getTodayGmt7DateString()} value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
        <FormField label={t('payroll:offboarding.reason')} htmlFor="ob-reason" required>
          <Textarea id="ob-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      </div>
    </Modal>
  );
}

const FILTERS = ['', 'PENDING', 'HANDOVER', 'SETTLING', 'COMPLETED', 'REJECTED', 'CANCELLED'];

function ManageRequests({ canApprove, canSettle }: { canApprove: boolean; canSettle: boolean }) {
  const { t } = useTranslation();
  const { map: names } = useUserNameMap();
  const query = useOffboardingList();
  const [filter, setFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = (query.data ?? []).filter((request) => !filter || request.status === filter);
  const selected = (query.data ?? []).find((request) => request.id === selectedId) ?? null;
  return (
    <Section title={t('payroll:offboarding.manage')}>
      <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-56" aria-label={t('payroll:offboarding.status')}>
        {FILTERS.map((value) => (
          <option key={value} value={value}>
            {value ? t(`payroll:offboardingStatus.${value}`) : t('payroll:offboarding.allStatuses')}
          </option>
        ))}
      </Select>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-border-subtle text-left text-text-secondary">
              <th className="py-2 pr-3 font-medium">{t('payroll:runs.employee')}</th>
              <th className="py-2 pr-3 font-medium">{t('payroll:offboarding.lastDay')}</th>
              <th className="py-2 pr-3 font-medium">{t('payroll:offboarding.reason')}</th>
              <th className="py-2 font-medium">{t('payroll:offboarding.status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((request) => (
              <tr key={request.id} onClick={() => setSelectedId(request.id)} className="cursor-pointer border-b border-border-subtle last:border-0 hover:bg-bg-subtle">
                <td className="py-2 pr-3">{names[request.userId] ?? request.userId}</td>
                <td className="py-2 pr-3">{formatDate(request.lastWorkingDate ?? request.requestedLastDay)}</td>
                <td className="py-2 pr-3 text-text-secondary">{request.reason}</td>
                <td className="py-2">
                  <StatusBadge ns="offboardingStatus" value={request.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="py-4 text-center text-[13px] text-text-secondary">{t('payroll:offboarding.empty')}</p>}
      </QueryState>
      {selected && (
        <RequestModal request={selected} name={names[selected.userId] ?? selected.userId} canApprove={canApprove} canSettle={canSettle} onClose={() => setSelectedId(null)} />
      )}
    </Section>
  );
}

function RequestModal({ request, name, canApprove, canSettle, onClose }: { request: OffboardingRequest; name: string; canApprove: boolean; canSettle: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal open onClose={onClose} size="lg" title={name}>
      <div className="space-y-4 text-[13px]">
        <div className="flex items-center justify-between gap-2">
          <span>{t('payroll:offboarding.lastDayValue', { date: formatDate(request.lastWorkingDate ?? request.requestedLastDay) })}</span>
          <StatusBadge ns="offboardingStatus" value={request.status} />
        </div>
        <p className="text-text-secondary">{request.reason}</p>
        <NoticeHint request={request} />
        {request.status === 'PENDING' && canApprove && <DecisionForm request={request} onDone={onClose} />}
        {request.status === 'HANDOVER' && <HandoverForm request={request} editable={canApprove} />}
        {(request.status === 'SETTLING' || request.status === 'COMPLETED') && <SettlementForm request={request} editable={canSettle && request.status === 'SETTLING'} />}
      </div>
    </Modal>
  );
}

function DecisionForm({ request, onDone }: { request: OffboardingRequest; onDone: () => void }) {
  const { t } = useTranslation();
  const [lastDay, setLastDay] = useState(request.requestedLastDay);
  const [note, setNote] = useState('');
  const approve = useAction(() => offboardingApi.approve(request.id, { lastWorkingDate: lastDay, note: note || undefined }), [KEYS.offboarding], 'payroll:offboarding.approved');
  const reject = useAction(() => offboardingApi.reject(request.id, note), [KEYS.offboarding], 'payroll:offboarding.rejected');
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={t('payroll:offboarding.lastDay')} htmlFor="dc-date">
          <Input id="dc-date" type="date" value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
        </FormField>
        <FormField label={t('payroll:offboarding.note')} htmlFor="dc-note" hint={t('payroll:offboarding.rejectNeedsNote')}>
          <Input id="dc-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </FormField>
      </div>
      <div className="flex gap-2">
        <Button isLoading={approve.isPending} onClick={() => approve.mutate(undefined, { onSuccess: onDone })}>
          {t('payroll:offboarding.approve')}
        </Button>
        <Button variant="outline" isLoading={reject.isPending} disabled={!note.trim()} onClick={() => reject.mutate(undefined, { onSuccess: onDone })}>
          {t('payroll:offboarding.reject')}
        </Button>
      </div>
    </div>
  );
}

function HandoverForm({ request, editable }: { request: OffboardingRequest; editable: boolean }) {
  const { t } = useTranslation();
  const { users } = useUserNameMap();
  const [items, setItems] = useState<HandoverItem[]>(request.handoverItems);
  const save = useAction(() => offboardingApi.updateHandover(request.id, items), [KEYS.offboarding], 'payroll:offboarding.handoverSaved');
  const complete = useAction(() => offboardingApi.completeHandover(request.id), [KEYS.offboarding], 'payroll:offboarding.handoverCompleted');
  const update = (index: number, patch: Partial<HandoverItem>) => setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const dirty = JSON.stringify(items) !== JSON.stringify(request.handoverItems);
  return (
    <div className="space-y-3">
      <h3 className="font-semibold">{t('payroll:offboarding.handover')}</h3>
      {items.map((item, index) => (
        <div key={index} className="grid grid-cols-[auto_1fr_200px] items-center gap-2">
          <Checkbox checked={item.done} disabled={!editable} onChange={(e) => update(index, { done: e.target.checked })} aria-label={item.title} />
          <Input value={item.title} disabled={!editable} onChange={(e) => update(index, { title: e.target.value })} aria-label={t('payroll:offboarding.handoverItem')} />
          <Select value={item.assigneeId ?? ''} disabled={!editable} onChange={(e) => update(index, { assigneeId: e.target.value || null })} aria-label={t('payroll:offboarding.assignee')}>
            <option value="">{t('payroll:offboarding.assignee')}</option>
            {users
              .filter((user) => user.id !== request.userId)
              .map((user) => (
                <option key={user.id} value={user.id}>
                  {user.fullName}
                </option>
              ))}
          </Select>
        </div>
      ))}
      {editable && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setItems((prev) => [...prev, { title: '', done: false }])}>
            {t('payroll:offboarding.addItem')}
          </Button>
          <Button variant="outline" size="sm" isLoading={save.isPending} disabled={!dirty || items.some((item) => !item.title.trim())} onClick={() => save.mutate(undefined)}>
            {t('payroll:common.save')}
          </Button>
          <Button size="sm" isLoading={complete.isPending} disabled={dirty || items.some((item) => !item.done)} onClick={() => complete.mutate(undefined)}>
            {t('payroll:offboarding.completeHandover')}
          </Button>
        </div>
      )}
    </div>
  );
}

function SettlementForm({ request, editable }: { request: OffboardingRequest; editable: boolean }) {
  const { t } = useTranslation();
  const money = useMoney();
  const [form, setForm] = useState({
    severanceAmount: String(request.severanceAmount ?? 0),
    unusedLeaveDays: String(request.unusedLeaveDays ?? 0),
    unusedLeaveAmount: String(request.unusedLeaveAmount ?? 0),
    note: request.settlementNote ?? '',
  });
  const save = useAction(
    () =>
      offboardingApi.updateSettlement(request.id, {
        severanceAmount: Number(form.severanceAmount) || 0,
        unusedLeaveDays: Number(form.unusedLeaveDays) || 0,
        unusedLeaveAmount: Number(form.unusedLeaveAmount) || 0,
        note: form.note,
      }),
    [KEYS.offboarding],
    'payroll:offboarding.settlementSaved',
  );
  const complete = useAction(() => offboardingApi.complete(request.id), [KEYS.offboarding, ['contracts']], 'payroll:offboarding.completed');
  if (!editable) {
    return (
      <div className="space-y-1">
        <h3 className="font-semibold">{t('payroll:offboarding.settlement')}</h3>
        <p>{`${t('payroll:offboarding.severance')}: ${money(request.severanceAmount)}`}</p>
        <p>{`${t('payroll:offboarding.unusedLeave')}: ${request.unusedLeaveDays ?? 0} — ${money(request.unusedLeaveAmount)}`}</p>
        {request.settlementNote && <p className="text-text-secondary">{request.settlementNote}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <h3 className="font-semibold">{t('payroll:offboarding.settlement')}</h3>
      <p className="text-[12px] text-text-secondary">{t('payroll:offboarding.settlementHint')}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label={t('payroll:offboarding.severance')} htmlFor="st-sev">
          <Input id="st-sev" type="number" min={0} value={form.severanceAmount} onChange={(e) => setForm({ ...form, severanceAmount: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:offboarding.unusedLeaveDays')} htmlFor="st-days">
          <Input id="st-days" type="number" min={0} step="0.5" value={form.unusedLeaveDays} onChange={(e) => setForm({ ...form, unusedLeaveDays: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:offboarding.unusedLeaveAmount')} htmlFor="st-amount">
          <Input id="st-amount" type="number" min={0} value={form.unusedLeaveAmount} onChange={(e) => setForm({ ...form, unusedLeaveAmount: e.target.value })} />
        </FormField>
      </div>
      <FormField label={t('payroll:offboarding.note')} htmlFor="st-note">
        <Textarea id="st-note" rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      </FormField>
      <div className="flex gap-2">
        <Button variant="outline" isLoading={save.isPending} onClick={() => save.mutate(undefined)}>
          {t('payroll:common.save')}
        </Button>
        <Button isLoading={complete.isPending} onClick={() => complete.mutate(undefined)}>
          {t('payroll:offboarding.complete')}
        </Button>
      </div>
    </div>
  );
}
