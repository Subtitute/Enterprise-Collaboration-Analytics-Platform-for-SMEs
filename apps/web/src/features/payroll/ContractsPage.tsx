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
import { contractsApi, type Allowance, type ContractType, type LaborContract } from './api';
import { KEYS, useAction, useContracts, useMyContracts } from './hooks';
import { PageHeader, PeopleOpsNav, Section, StatusBadge, useMoney } from './shared';

/** 10/12/2026: hop dong lao dong - hop dong cua toi (moi nguoi) va quan ly hop dong (CONTRACT_VIEW/MANAGE). */
export function ContractsPage() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const canView = permissions.includes(PERMISSIONS.CONTRACT_VIEW);
  const canManage = permissions.includes(PERMISSIONS.CONTRACT_MANAGE);
  const [tab, setTab] = useState('mine');
  return (
    <div className="space-y-5">
      <PageHeader title={t('payroll:contracts.title')} subtitle={t('payroll:contracts.subtitle')} />
      <PeopleOpsNav />
      {canView && (
        <Tabs
          tabs={[
            { value: 'mine', label: t('payroll:contracts.mine') },
            { value: 'manage', label: t('payroll:contracts.manage') },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}
      {tab === 'mine' && <MyContracts />}
      {tab === 'manage' && canView && <ManageContracts canManage={canManage} />}
    </div>
  );
}

function MyContracts() {
  const { t } = useTranslation();
  const query = useMyContracts();
  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
      {(query.data ?? []).length === 0 ? (
        <EmptyState title={t('payroll:contracts.emptyMine')} />
      ) : (
        <div className="space-y-4">
          {(query.data ?? []).map((contract) => (
            <Section key={contract.id} title={contract.contractNumber} action={<StatusBadge ns="contractState" value={contract.state} />}>
              <ContractSummary contract={contract} />
            </Section>
          ))}
        </div>
      )}
    </QueryState>
  );
}

function ContractSummary({ contract }: { contract: LaborContract }) {
  const { t } = useTranslation();
  const money = useMoney();
  const terms = contract.currentTerms;
  const rows: [string, string][] = [
    [t('payroll:contracts.type'), t(`payroll:contractType.${contract.type}`)],
    [t('payroll:contracts.period'), `${formatDate(contract.startDate)} – ${contract.effectiveEndDate ? formatDate(contract.effectiveEndDate) : t('payroll:contracts.noEnd')}`],
    [t('payroll:contracts.baseSalary'), money(terms.baseSalary)],
    [t('payroll:contracts.insuranceSalary'), money(terms.insuranceSalary)],
    [t('payroll:contracts.allowances'), terms.allowances.length ? terms.allowances.map((a) => `${a.name}: ${money(a.amount)}`).join('; ') : '—'],
  ];
  if (contract.terminatedOn) rows.push([t('payroll:contracts.terminatedOn'), `${formatDate(contract.terminatedOn)} — ${contract.terminationReason ?? ''}`]);
  return (
    <div className="space-y-3 text-[13px]">
      <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-[180px_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-text-secondary">{label}</dt>
            <dd className="text-text-primary">{value}</dd>
          </div>
        ))}
      </dl>
      {contract.appendices.length > 0 && (
        <div>
          <h3 className="mb-1 font-semibold">{t('payroll:contracts.appendices')}</h3>
          <ul className="space-y-1 text-text-secondary">
            {contract.appendices.map((appendix) => (
              <li key={appendix.id}>
                {`${appendix.appendixNumber} · ${formatDate(appendix.effectiveDate)}: `}
                {[
                  appendix.baseSalary != null && `${t('payroll:contracts.baseSalary')} ${money(appendix.baseSalary)}`,
                  appendix.insuranceSalary != null && `${t('payroll:contracts.insuranceSalary')} ${money(appendix.insuranceSalary)}`,
                  appendix.allowances && t('payroll:contracts.allowancesChanged'),
                  appendix.endDate && `${t('payroll:contracts.extendedTo')} ${formatDate(appendix.endDate)}`,
                ]
                  .filter(Boolean)
                  .join('; ')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const STATES = ['', 'ACTIVE', 'UPCOMING', 'EXPIRED', 'TERMINATED'];

function ManageContracts({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { map: names } = useUserNameMap();
  const [state, setState] = useState('');
  const [expiring, setExpiring] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<LaborContract | null>(null);
  const query = useContracts({ ...(state ? { state } : {}), ...(expiring ? { expiringWithinDays: 30 } : {}) });
  return (
    <Section title={t('payroll:contracts.manage')} action={canManage && <Button size="sm" onClick={() => setCreating(true)}>{t('payroll:contracts.add')}</Button>}>
      <div className="flex flex-wrap items-center gap-3 text-[13px]">
        <Select value={state} onChange={(e) => setState(e.target.value)} aria-label={t('payroll:contracts.state')} className="w-48">
          {STATES.map((value) => (
            <option key={value} value={value}>
              {value ? t(`payroll:contractState.${value}`) : t('payroll:contracts.allStates')}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2">
          <Checkbox checked={expiring} onChange={(e) => setExpiring(e.target.checked)} />
          {t('payroll:contracts.expiringSoon')}
        </label>
      </div>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border-subtle text-left text-text-secondary">
                <th className="py-2 pr-3 font-medium">{t('payroll:runs.employee')}</th>
                <th className="py-2 pr-3 font-medium">{t('payroll:contracts.number')}</th>
                <th className="py-2 pr-3 font-medium">{t('payroll:contracts.type')}</th>
                <th className="py-2 pr-3 font-medium">{t('payroll:contracts.period')}</th>
                <th className="py-2 pr-3 text-right font-medium">{t('payroll:contracts.baseSalary')}</th>
                <th className="py-2 font-medium">{t('payroll:contracts.state')}</th>
              </tr>
            </thead>
            <tbody>
              {(query.data ?? []).map((contract) => (
                <tr key={contract.id} onClick={() => setSelected(contract)} className="cursor-pointer border-b border-border-subtle last:border-0 hover:bg-bg-subtle">
                  <td className="py-2 pr-3">{names[contract.userId] ?? contract.userId}</td>
                  <td className="py-2 pr-3">{contract.contractNumber}</td>
                  <td className="py-2 pr-3">{t(`payroll:contractType.${contract.type}`)}</td>
                  <td className="py-2 pr-3">{`${formatDate(contract.startDate)} – ${contract.effectiveEndDate ? formatDate(contract.effectiveEndDate) : '…'}`}</td>
                  <td className="py-2 pr-3 text-right font-mono">{money(contract.currentTerms.baseSalary)}</td>
                  <td className="py-2">
                    <StatusBadge ns="contractState" value={contract.state} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(query.data ?? []).length === 0 && !query.isLoading && <p className="py-4 text-center text-[13px] text-text-secondary">{t('payroll:contracts.empty')}</p>}
        </div>
      </QueryState>
      {creating && <ContractFormModal onClose={() => setCreating(false)} />}
      {selected && <ContractDetailModal contract={selected} name={names[selected.userId] ?? selected.userId} canManage={canManage} onClose={() => setSelected(null)} />}
    </Section>
  );
}

function AllowancesEditor({ value, onChange }: { value: Allowance[]; onChange: (next: Allowance[]) => void }) {
  const { t } = useTranslation();
  const update = (index: number, patch: Partial<Allowance>) => onChange(value.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <div className="space-y-2">
      {value.map((allowance, index) => (
        <div key={index} className="grid grid-cols-[1fr_1.4fr_1fr_auto] gap-2">
          <Input placeholder="PC_AN_TRUA" value={allowance.code} onChange={(e) => update(index, { code: e.target.value.toUpperCase() })} aria-label={t('payroll:contracts.allowanceCode')} />
          <Input value={allowance.name} onChange={(e) => update(index, { name: e.target.value })} aria-label={t('payroll:contracts.allowanceName')} placeholder={t('payroll:contracts.allowanceName')} />
          <Input type="number" min={0} value={allowance.amount} onChange={(e) => update(index, { amount: Number(e.target.value) })} aria-label={t('payroll:contracts.allowanceAmount')} />
          <Button variant="ghost" size="sm" onClick={() => onChange(value.filter((_, i) => i !== index))}>
            ×
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...value, { code: 'PC_', name: '', amount: 0 }])}>
        {t('payroll:contracts.addAllowance')}
      </Button>
    </div>
  );
}

const TYPES: ContractType[] = ['INDEFINITE', 'FIXED_TERM', 'PROBATION', 'SHORT_TERM'];

function ContractFormModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { users } = useUserNameMap();
  const [form, setForm] = useState({
    userId: '',
    contractNumber: '',
    type: 'INDEFINITE' as ContractType,
    startDate: getTodayGmt7DateString(),
    endDate: '',
    baseSalary: '',
    insuranceSalary: '',
    note: '',
  });
  const [allowances, setAllowances] = useState<Allowance[]>([]);
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));
  const save = useAction(
    () =>
      contractsApi.create({
        userId: form.userId,
        contractNumber: form.contractNumber,
        type: form.type,
        startDate: form.startDate,
        endDate: form.type === 'INDEFINITE' ? null : form.endDate || null,
        baseSalary: Number(form.baseSalary),
        insuranceSalary: Number(form.insuranceSalary || 0),
        allowances,
        note: form.note || undefined,
      }),
    [KEYS.contracts, KEYS.payroll],
    'payroll:contracts.created',
  );
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={t('payroll:contracts.add')}
      footer={
        <Button isLoading={save.isPending} disabled={!form.userId || !form.contractNumber || !form.baseSalary} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>
          {t('payroll:common.save')}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={t('payroll:runs.employee')} htmlFor="ct-user" required>
          <Select id="ct-user" value={form.userId} onChange={(e) => set({ userId: e.target.value })}>
            <option value="">{t('payroll:common.choose')}</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.fullName}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={t('payroll:contracts.number')} htmlFor="ct-number" required>
          <Input id="ct-number" value={form.contractNumber} onChange={(e) => set({ contractNumber: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:contracts.type')} htmlFor="ct-type" hint={t(`payroll:contractTypeHint.${form.type}`)}>
          <Select id="ct-type" value={form.type} onChange={(e) => set({ type: e.target.value as ContractType })}>
            {TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`payroll:contractType.${type}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <div className="grid grid-cols-2 gap-2">
          <FormField label={t('payroll:contracts.startDate')} htmlFor="ct-start">
            <Input id="ct-start" type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </FormField>
          <FormField label={t('payroll:contracts.endDate')} htmlFor="ct-end">
            <Input id="ct-end" type="date" value={form.endDate} disabled={form.type === 'INDEFINITE'} onChange={(e) => set({ endDate: e.target.value })} />
          </FormField>
        </div>
        <FormField label={t('payroll:contracts.baseSalary')} htmlFor="ct-base" required>
          <Input id="ct-base" type="number" min={0} value={form.baseSalary} onChange={(e) => set({ baseSalary: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:contracts.insuranceSalary')} htmlFor="ct-ins" hint={t('payroll:contracts.insuranceHint')}>
          <Input id="ct-ins" type="number" min={0} value={form.insuranceSalary} onChange={(e) => set({ insuranceSalary: e.target.value })} />
        </FormField>
        <div className="sm:col-span-2">
          <FormField label={t('payroll:contracts.allowances')} hint={t('payroll:contracts.allowanceHint')}>
            <AllowancesEditor value={allowances} onChange={setAllowances} />
          </FormField>
        </div>
        <FormField label={t('payroll:contracts.note')} htmlFor="ct-note" className="sm:col-span-2">
          <Textarea id="ct-note" rows={2} value={form.note} onChange={(e) => set({ note: e.target.value })} />
        </FormField>
      </div>
    </Modal>
  );
}

function ContractDetailModal({ contract, name, canManage, onClose }: { contract: LaborContract; name: string; canManage: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'view' | 'appendix' | 'terminate'>('view');
  const active = contract.status === 'ACTIVE';
  return (
    <Modal open onClose={onClose} size="lg" title={`${contract.contractNumber} — ${name}`}>
      {mode === 'view' && (
        <div className="space-y-4">
          <ContractSummary contract={contract} />
          {canManage && active && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setMode('appendix')}>
                {t('payroll:contracts.addAppendix')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setMode('terminate')}>
                {t('payroll:contracts.terminate')}
              </Button>
            </div>
          )}
        </div>
      )}
      {mode === 'appendix' && <AppendixForm contract={contract} onDone={onClose} />}
      {mode === 'terminate' && <TerminateForm contract={contract} onDone={onClose} />}
    </Modal>
  );
}

function AppendixForm({ contract, onDone }: { contract: LaborContract; onDone: () => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ appendixNumber: '', effectiveDate: getTodayGmt7DateString(), baseSalary: '', insuranceSalary: '', endDate: '', note: '' });
  const [changeAllowances, setChangeAllowances] = useState(false);
  const [allowances, setAllowances] = useState<Allowance[]>(contract.currentTerms.allowances);
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));
  const save = useAction(
    () =>
      contractsApi.addAppendix(contract.id, {
        appendixNumber: form.appendixNumber,
        effectiveDate: form.effectiveDate,
        ...(form.baseSalary ? { baseSalary: Number(form.baseSalary) } : {}),
        ...(form.insuranceSalary ? { insuranceSalary: Number(form.insuranceSalary) } : {}),
        ...(form.endDate ? { endDate: form.endDate } : {}),
        ...(changeAllowances ? { allowances } : {}),
        note: form.note || undefined,
      }),
    [KEYS.contracts, KEYS.payroll],
    'payroll:contracts.appendixAdded',
  );
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={t('payroll:contracts.appendixNumber')} htmlFor="ap-number" required>
          <Input id="ap-number" value={form.appendixNumber} onChange={(e) => set({ appendixNumber: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:contracts.effectiveDate')} htmlFor="ap-date">
          <Input id="ap-date" type="date" value={form.effectiveDate} onChange={(e) => set({ effectiveDate: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:contracts.newBaseSalary')} htmlFor="ap-base">
          <Input id="ap-base" type="number" min={0} value={form.baseSalary} onChange={(e) => set({ baseSalary: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:contracts.newInsuranceSalary')} htmlFor="ap-ins">
          <Input id="ap-ins" type="number" min={0} value={form.insuranceSalary} onChange={(e) => set({ insuranceSalary: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:contracts.newEndDate')} htmlFor="ap-end" hint={t('payroll:contracts.extendHint')}>
          <Input id="ap-end" type="date" value={form.endDate} disabled={contract.type === 'INDEFINITE'} onChange={(e) => set({ endDate: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:contracts.note')} htmlFor="ap-note">
          <Input id="ap-note" value={form.note} onChange={(e) => set({ note: e.target.value })} />
        </FormField>
      </div>
      <label className="flex items-center gap-2 text-[13px]">
        <Checkbox checked={changeAllowances} onChange={(e) => setChangeAllowances(e.target.checked)} />
        {t('payroll:contracts.changeAllowances')}
      </label>
      {changeAllowances && <AllowancesEditor value={allowances} onChange={setAllowances} />}
      <Button isLoading={save.isPending} disabled={!form.appendixNumber} onClick={() => save.mutate(undefined, { onSuccess: onDone })}>
        {t('payroll:common.save')}
      </Button>
    </div>
  );
}

function TerminateForm({ contract, onDone }: { contract: LaborContract; onDone: () => void }) {
  const { t } = useTranslation();
  const [date, setDate] = useState(getTodayGmt7DateString());
  const [reason, setReason] = useState('');
  const save = useAction(() => contractsApi.terminate(contract.id, date, reason), [KEYS.contracts, KEYS.payroll], 'payroll:contracts.terminated');
  return (
    <div className="space-y-3">
      <FormField label={t('payroll:contracts.terminatedOn')} htmlFor="tm-date">
        <Input id="tm-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </FormField>
      <FormField label={t('payroll:contracts.terminationReason')} htmlFor="tm-reason" required>
        <Textarea id="tm-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <Button variant="danger" isLoading={save.isPending} disabled={!reason.trim()} onClick={() => save.mutate(undefined, { onSuccess: onDone })}>
        {t('payroll:contracts.terminate')}
      </Button>
    </div>
  );
}
