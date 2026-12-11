import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox, FormField, Input, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { useUserNameMap } from '@/hooks/useOrgUsers';
import { formatDate, getTodayGmt7DateString } from '@/lib/utils';
import { payrollApi, type ComponentKind, type PayrollParameter, type SalaryComponent } from './api';
import { KEYS, useAction, usePayrollParameters, usePayrollProfiles, usePayrollVariables, useSalaryComponents } from './hooks';
import { Section } from './shared';

/** 10/12/2026: cau hinh bang luong - thanh phan (cong thuc), tham so phap ly theo ngay hieu luc, ho so thue. */
export function PayrollSettings({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState('components');
  return (
    <div className="space-y-4">
      <Tabs
        tabs={[
          { value: 'components', label: t('payroll:settings.components') },
          { value: 'parameters', label: t('payroll:settings.parameters') },
          { value: 'profiles', label: t('payroll:settings.profiles') },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'components' && <ComponentsPanel canManage={canManage} />}
      {tab === 'parameters' && <ParametersPanel canManage={canManage} />}
      {tab === 'profiles' && <ProfilesPanel canManage={canManage} />}
    </div>
  );
}

const KINDS: ComponentKind[] = ['EARNING', 'DEDUCTION', 'EMPLOYER', 'INFO'];

function ComponentsPanel({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const query = useSalaryComponents();
  const [editing, setEditing] = useState<SalaryComponent | 'new' | null>(null);
  return (
    <Section
      title={t('payroll:settings.components')}
      action={canManage && <Button size="sm" onClick={() => setEditing('new')}>{t('payroll:settings.addComponent')}</Button>}
    >
      <p className="text-[12px] text-text-secondary">{t('payroll:settings.componentsHint')}</p>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border-subtle text-left text-text-secondary">
                <th className="py-2 pr-3 font-medium">{t('payroll:settings.code')}</th>
                <th className="py-2 pr-3 font-medium">{t('payroll:settings.name')}</th>
                <th className="py-2 pr-3 font-medium">{t('payroll:settings.kind')}</th>
                <th className="py-2 font-medium">{t('payroll:settings.formula')}</th>
              </tr>
            </thead>
            <tbody>
              {(query.data ?? []).map((component) => (
                <tr
                  key={component.id}
                  onClick={() => canManage && setEditing(component)}
                  className={`border-b border-border-subtle last:border-0 ${canManage ? 'cursor-pointer hover:bg-bg-subtle' : ''} ${component.active ? '' : 'opacity-50'}`}
                >
                  <td className="py-2 pr-3 font-mono text-[12px]">{component.code}</td>
                  <td className="py-2 pr-3">{component.name}</td>
                  <td className="py-2 pr-3">
                    <Badge variant="outline">{t(`payroll:kind.${component.kind}`)}</Badge>
                  </td>
                  <td className="py-2 font-mono text-[12px] text-text-secondary">{component.formula}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </QueryState>
      {editing && <ComponentModal component={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function ComponentModal({ component, onClose }: { component: SalaryComponent | null; onClose: () => void }) {
  const { t } = useTranslation();
  const variables = usePayrollVariables();
  const [form, setForm] = useState({
    code: component?.code ?? '',
    name: component?.name ?? '',
    kind: component?.kind ?? ('EARNING' as ComponentKind),
    formula: component?.formula ?? '',
    taxable: component?.taxable ?? true,
    sortOrder: component?.sortOrder ?? 1000,
    active: component?.active ?? true,
  });
  const save = useAction(
    () => (component ? payrollApi.updateComponent(component.id, { name: form.name, kind: form.kind, formula: form.formula, taxable: form.taxable, sortOrder: Number(form.sortOrder), active: form.active }) : payrollApi.createComponent({ ...form, sortOrder: Number(form.sortOrder) })),
    [KEYS.payroll],
    'payroll:settings.saved',
  );
  const remove = useAction(() => payrollApi.deleteComponent(component?.id as string), [KEYS.payroll], 'payroll:settings.deleted');
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={component ? component.code : t('payroll:settings.addComponent')}
      footer={
        <div className="flex w-full justify-between gap-2">
          {component ? (
            <Button variant="danger" isLoading={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: onClose })}>
              {t('payroll:common.delete')}
            </Button>
          ) : (
            <span />
          )}
          <Button isLoading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>
            {t('payroll:common.save')}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={t('payroll:settings.code')} htmlFor="c-code" hint={t('payroll:settings.codeHint')}>
          <Input id="c-code" value={form.code} disabled={!!component} onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
        </FormField>
        <FormField label={t('payroll:settings.name')} htmlFor="c-name">
          <Input id="c-name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:settings.kind')} htmlFor="c-kind">
          <Select id="c-kind" value={form.kind} onChange={(e) => set({ kind: e.target.value as ComponentKind })}>
            {KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`payroll:kind.${kind}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={t('payroll:settings.sortOrder')} htmlFor="c-order">
          <Input id="c-order" type="number" min={0} value={form.sortOrder} onChange={(e) => set({ sortOrder: Number(e.target.value) })} />
        </FormField>
        <FormField label={t('payroll:settings.formula')} htmlFor="c-formula" className="sm:col-span-2" hint={t('payroll:settings.formulaHint')}>
          <Textarea id="c-formula" rows={3} className="font-mono" value={form.formula} onChange={(e) => set({ formula: e.target.value })} />
        </FormField>
        <label className="flex items-center gap-2 text-[13px]">
          <Checkbox checked={form.taxable} onChange={(e) => set({ taxable: e.target.checked })} />
          {t('payroll:settings.taxable')}
        </label>
        <label className="flex items-center gap-2 text-[13px]">
          <Checkbox checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
          {t('payroll:settings.active')}
        </label>
      </div>
      {variables.data && (
        <details className="mt-4 text-[12px]">
          <summary className="cursor-pointer text-text-secondary">{t('payroll:settings.variablesHelp')}</summary>
          <ul className="mt-2 grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">
            {variables.data.variables.map((variable) => (
              <li key={variable.code}>
                <span className="font-mono">{variable.code}</span> <span className="text-text-secondary">— {variable.label}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-text-secondary">{t('payroll:settings.parametersList', { list: variables.data.parameters.join(', ') })}</p>
          <p className="mt-1 text-text-secondary">{t('payroll:settings.functionsList', { list: variables.data.functions.join(', '), prefix: variables.data.allowancePrefix })}</p>
        </details>
      )}
    </Modal>
  );
}

function ParametersPanel({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const query = usePayrollParameters();
  const [editing, setEditing] = useState<PayrollParameter | 'new' | null>(null);
  const current = query.data?.current ?? {};
  const today = getTodayGmt7DateString();
  // Dong dang ap dung hom nay cua moi ma = ngay hieu luc lon nhat <= hom nay.
  const applied = useMemo(() => {
    const result = new Set<string>();
    const best = new Map<string, PayrollParameter>();
    for (const row of query.data?.rows ?? []) {
      if (row.effectiveFrom > today) continue;
      const prev = best.get(row.code);
      if (!prev || row.effectiveFrom > prev.effectiveFrom) best.set(row.code, row);
    }
    best.forEach((row) => result.add(row.id));
    return result;
  }, [query.data?.rows, today]);
  return (
    <Section
      title={t('payroll:settings.parameters')}
      action={canManage && <Button size="sm" onClick={() => setEditing('new')}>{t('payroll:settings.addParameter')}</Button>}
    >
      <p className="text-[12px] text-text-secondary">{t('payroll:settings.parametersHint')}</p>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border-subtle text-left text-text-secondary">
                <th className="py-2 pr-3 font-medium">{t('payroll:settings.code')}</th>
                <th className="py-2 pr-3 font-medium">{t('payroll:settings.effectiveFrom')}</th>
                <th className="py-2 pr-3 text-right font-medium">{t('payroll:settings.value')}</th>
                <th className="py-2 font-medium">{t('payroll:settings.description')}</th>
              </tr>
            </thead>
            <tbody>
              {(query.data?.rows ?? []).map((row) => (
                <tr
                  key={row.id}
                  onClick={() => canManage && setEditing(row)}
                  className={`border-b border-border-subtle last:border-0 ${canManage ? 'cursor-pointer hover:bg-bg-subtle' : ''} ${applied.has(row.id) ? '' : 'text-text-tertiary'}`}
                >
                  <td className="py-2 pr-3 font-mono text-[12px]">
                    {row.code}
                    {applied.has(row.id) && <Badge variant="success" className="ml-2">{t('payroll:settings.applied')}</Badge>}
                  </td>
                  <td className="py-2 pr-3">{formatDate(row.effectiveFrom)}</td>
                  <td className="py-2 pr-3 text-right font-mono">{row.value.toLocaleString()}</td>
                  <td className="py-2">{row.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {current.LUONG_TOI_THIEU_VUNG !== undefined && (
          <p className="text-[12px] text-text-secondary">{t('payroll:settings.regionalNow', { value: current.LUONG_TOI_THIEU_VUNG.toLocaleString() })}</p>
        )}
      </QueryState>
      {editing && <ParameterModal parameter={editing === 'new' ? null : editing} codes={[...new Set((query.data?.rows ?? []).map((r) => r.code))]} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function ParameterModal({ parameter, codes, onClose }: { parameter: PayrollParameter | null; codes: string[]; onClose: () => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    code: parameter?.code ?? '',
    effectiveFrom: parameter?.effectiveFrom ?? getTodayGmt7DateString(),
    value: String(parameter?.value ?? ''),
    description: parameter?.description ?? '',
  });
  const save = useAction(
    () =>
      parameter
        ? payrollApi.updateParameter(parameter.id, { value: Number(form.value), description: form.description })
        : payrollApi.createParameter({ code: form.code, effectiveFrom: form.effectiveFrom, value: Number(form.value), description: form.description }),
    [KEYS.payroll],
    'payroll:settings.saved',
  );
  const remove = useAction(() => payrollApi.deleteParameter(parameter?.id as string), [KEYS.payroll], 'payroll:settings.deleted');
  return (
    <Modal
      open
      onClose={onClose}
      title={parameter ? parameter.code : t('payroll:settings.addParameter')}
      footer={
        <div className="flex w-full justify-between gap-2">
          {parameter ? (
            <Button variant="danger" isLoading={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: onClose })}>
              {t('payroll:common.delete')}
            </Button>
          ) : (
            <span />
          )}
          <Button isLoading={save.isPending} disabled={form.value === '' || Number.isNaN(Number(form.value))} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>
            {t('payroll:common.save')}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3">
        <FormField label={t('payroll:settings.code')} htmlFor="p-code" hint={parameter ? undefined : t('payroll:settings.newMilestoneHint')}>
          <Input id="p-code" list="p-codes" value={form.code} disabled={!!parameter} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
          <datalist id="p-codes">
            {codes.map((code) => (
              <option key={code} value={code} />
            ))}
          </datalist>
        </FormField>
        <FormField label={t('payroll:settings.effectiveFrom')} htmlFor="p-date">
          <Input id="p-date" type="date" value={form.effectiveFrom} disabled={!!parameter} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:settings.value')} htmlFor="p-value">
          <Input id="p-value" type="number" step="any" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
        </FormField>
        <FormField label={t('payroll:settings.description')} htmlFor="p-desc">
          <Input id="p-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </FormField>
      </div>
    </Modal>
  );
}

function ProfilesPanel({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const query = usePayrollProfiles();
  const { users } = useUserNameMap();
  const [editing, setEditing] = useState<{ userId: string; name: string } | null>(null);
  const profiles = new Map((query.data ?? []).map((profile) => [profile.userId, profile]));
  return (
    <Section title={t('payroll:settings.profiles')}>
      <p className="text-[12px] text-text-secondary">{t('payroll:settings.profilesHint')}</p>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-border-subtle text-left text-text-secondary">
              <th className="py-2 pr-3 font-medium">{t('payroll:runs.employee')}</th>
              <th className="py-2 pr-3 text-right font-medium">{t('payroll:settings.dependents')}</th>
              <th className="py-2 font-medium">{t('payroll:settings.taxCode')}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr
                key={user.id}
                onClick={() => canManage && setEditing({ userId: user.id, name: user.fullName })}
                className={`border-b border-border-subtle last:border-0 ${canManage ? 'cursor-pointer hover:bg-bg-subtle' : ''}`}
              >
                <td className="py-2 pr-3">{user.fullName}</td>
                <td className="py-2 pr-3 text-right font-mono">{profiles.get(user.id)?.dependents ?? 0}</td>
                <td className="py-2 font-mono">{profiles.get(user.id)?.taxCode ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </QueryState>
      {editing && <ProfileModal {...editing} dependents={profiles.get(editing.userId)?.dependents ?? 0} taxCode={profiles.get(editing.userId)?.taxCode ?? ''} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function ProfileModal({ userId, name, dependents, taxCode, onClose }: { userId: string; name: string; dependents: number; taxCode: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [count, setCount] = useState(String(dependents));
  const [code, setCode] = useState(taxCode);
  const save = useAction(() => payrollApi.upsertProfile(userId, Number(count) || 0, code.trim() || null), [KEYS.payroll], 'payroll:settings.saved');
  return (
    <Modal
      open
      onClose={onClose}
      title={name}
      size="sm"
      footer={
        <Button isLoading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>
          {t('payroll:common.save')}
        </Button>
      }
    >
      <div className="grid gap-3">
        <FormField label={t('payroll:settings.dependents')} htmlFor="pf-dep">
          <Input id="pf-dep" type="number" min={0} max={20} value={count} onChange={(e) => setCount(e.target.value)} />
        </FormField>
        <FormField label={t('payroll:settings.taxCode')} htmlFor="pf-tax">
          <Input id="pf-tax" value={code} onChange={(e) => setCode(e.target.value)} />
        </FormField>
      </div>
    </Modal>
  );
}
