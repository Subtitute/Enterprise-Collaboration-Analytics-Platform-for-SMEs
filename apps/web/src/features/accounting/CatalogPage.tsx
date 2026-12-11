import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Checkbox, FormField, Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { PERMISSIONS } from '@/constants/permissions';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/stores/auth.store';
import { PageHeader, Section } from '@/features/payroll/shared';
import { accountingApi, type Account, type AccountMapping, type AccountingSettings, type BalanceSide, type BankAccount, type Partner, type PartnerKind } from './api';
import { useAccountingAction, useAccountingSettings, useAccounts, useBankAccounts, usePartners } from './hooks';
import { AccountSelect, AccountingNav, Th } from './shared';

type CatalogTab = 'accounts' | 'partners' | 'banks' | 'settings';

function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className="flex items-center gap-2 text-[13px]">
      <Checkbox checked={checked} onChange={onChange} />
      {label}
    </label>
  );
}

/** 10/12/2026: danh muc ke toan - he thong tai khoan, doi tuong cong no, tai khoan ngan hang, cau hinh. */
export function CatalogPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<CatalogTab>('accounts');
  return (
    <div className="space-y-5">
      <PageHeader title={t('accounting:catalog.title')} subtitle={t('accounting:catalog.subtitle')} />
      <AccountingNav />
      <Tabs tabs={(['accounts', 'partners', 'banks', 'settings'] as const).map((value) => ({ value, label: t(`accounting:catalog.${value}`) }))} value={tab} onChange={(v) => setTab(v as CatalogTab)} />
      {tab === 'accounts' && <AccountsPanel />}
      {tab === 'partners' && <PartnersPanel />}
      {tab === 'banks' && <BanksPanel />}
      {tab === 'settings' && <SettingsPanel />}
    </div>
  );
}

const SIDES: BalanceSide[] = ['DEBIT', 'CREDIT', 'BOTH', 'NONE'];

function AccountsPanel() {
  const { t } = useTranslation();
  const canClose = usePermissions().includes(PERMISSIONS.ACCOUNTING_CLOSE);
  const query = useAccounts();
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  return (
    <Section title={t('accounting:catalog.accounts')} action={canClose && <Button size="sm" onClick={() => setEditing('new')}>{t('accounting:catalog.addAccount')}</Button>}>
      <p className="text-[13px] text-text-secondary">{t('accounting:catalog.accountsHint')}</p>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <table className="w-full text-[13px]">
          <thead className="text-text-secondary">
            <tr>
              <Th>{t('accounting:catalog.code')}</Th>
              <Th>{t('accounting:catalog.name')}</Th>
              <Th>{t('accounting:catalog.balanceSide')}</Th>
              <Th>{t('accounting:catalog.tracksPartner')}</Th>
              <Th>{''}</Th>
            </tr>
          </thead>
          <tbody>
            {(query.data ?? []).map((a) => (
              <tr key={a.id} className={cn('border-t border-border-subtle', !a.isActive && 'text-text-tertiary', a.level === 1 && 'font-medium')}>
                <td className="px-2 py-1.5 font-mono" style={{ paddingLeft: `${(a.level - 1) * 16 + 8}px` }}>{a.code}</td>
                <td className="px-2 py-1.5">{a.name}{!a.isActive && ` (${t('accounting:catalog.inactive')})`}</td>
                <td className="px-2 py-1.5">{t(`accounting:side.${a.balanceSide}`)}</td>
                <td className="px-2 py-1.5">{a.tracksPartner ? '✓' : ''}</td>
                <td className="px-2 py-1.5 text-right">{canClose && <Button variant="ghost" size="sm" onClick={() => setEditing(a)}>{t('accounting:common.edit')}</Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </QueryState>
      {editing && <AccountModal account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function AccountModal({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ code: account?.code ?? '', name: account?.name ?? '', balanceSide: account?.balanceSide ?? ('DEBIT' as BalanceSide), tracksPartner: account?.tracksPartner ?? false, isActive: account?.isActive ?? true });
  const save = useAccountingAction(
    () => (account ? accountingApi.updateAccount(account.id, { name: form.name, balanceSide: form.balanceSide, tracksPartner: form.tracksPartner, isActive: form.isActive }) : accountingApi.createAccount(form)),
    'accounting:common.saved',
  );
  const remove = useAccountingAction((id: string) => accountingApi.deleteAccount(id), 'accounting:common.deleted');
  return (
    <Modal
      open
      onClose={onClose}
      preventCloseWhilePending={save.isPending || remove.isPending}
      title={account ? `${account.code} - ${account.name}` : t('accounting:catalog.addAccount')}
      footer={
        <>
          {account && !account.isSystem && <Button variant="outline" isLoading={remove.isPending} onClick={() => remove.mutate(account.id, { onSuccess: onClose })}>{t('accounting:common.delete')}</Button>}
          <Button disabled={!form.code || !form.name.trim()} isLoading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>{t('accounting:common.save')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <FormField label={t('accounting:catalog.code')} htmlFor="a-code" hint={t('accounting:catalog.codeHint')}>
          <Input id="a-code" value={form.code} disabled={!!account} onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, '') })} />
        </FormField>
        <FormField label={t('accounting:catalog.name')} htmlFor="a-name">
          <Input id="a-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </FormField>
        <FormField label={t('accounting:catalog.balanceSide')} htmlFor="a-side">
          <Select id="a-side" value={form.balanceSide} onChange={(e) => setForm({ ...form, balanceSide: e.target.value as BalanceSide })}>
            {SIDES.map((s) => <option key={s} value={s}>{t(`accounting:side.${s}`)}</option>)}
          </Select>
        </FormField>
        <CheckField label={t('accounting:catalog.tracksPartner')} checked={form.tracksPartner} onChange={(e) => setForm({ ...form, tracksPartner: e.target.checked })} />
        {account && <CheckField label={t('accounting:catalog.active')} checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />}
      </div>
    </Modal>
  );
}

const KINDS: PartnerKind[] = ['CUSTOMER', 'SUPPLIER', 'EMPLOYEE', 'OTHER'];

function PartnersPanel() {
  const { t } = useTranslation();
  const canManage = usePermissions().includes(PERMISSIONS.ACCOUNTING_MANAGE);
  const [kind, setKind] = useState<PartnerKind | ''>('');
  const query = usePartners(kind || undefined);
  const [editing, setEditing] = useState<Partner | 'new' | null>(null);
  return (
    <Section
      title={t('accounting:catalog.partners')}
      action={
        <div className="flex gap-2">
          <div className="w-44"><Select value={kind} onChange={(e) => setKind(e.target.value as PartnerKind | '')} aria-label={t('accounting:catalog.kind')}>
            <option value="">{t('accounting:catalog.allKinds')}</option>
            {KINDS.map((k) => <option key={k} value={k}>{t(`accounting:partnerKind.${k}`)}</option>)}
          </Select></div>
          {canManage && <Button size="sm" onClick={() => setEditing('new')}>{t('accounting:catalog.addPartner')}</Button>}
        </div>
      }
    >
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <table className="w-full text-[13px]">
          <thead className="text-text-secondary">
            <tr>
              <Th>{t('accounting:catalog.code')}</Th>
              <Th>{t('accounting:catalog.name')}</Th>
              <Th>{t('accounting:catalog.kind')}</Th>
              <Th>{t('accounting:invoices.taxCode')}</Th>
              <Th>{t('accounting:catalog.origin')}</Th>
            </tr>
          </thead>
          <tbody>
            {(query.data ?? []).map((p) => (
              <tr key={p.id} className={cn('cursor-pointer border-t border-border-subtle hover:bg-bg-subtle', !p.isActive && 'text-text-tertiary')} onClick={() => canManage && setEditing(p)}>
                <td className="px-2 py-1.5 font-mono">{p.code}</td>
                <td className="px-2 py-1.5">{p.name}</td>
                <td className="px-2 py-1.5">{t(`accounting:partnerKind.${p.kind}`)}</td>
                <td className="px-2 py-1.5">{p.taxCode}</td>
                <td className="px-2 py-1.5">{p.externalRef ? t('accounting:catalog.synced') : t('accounting:catalog.manualEntry')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </QueryState>
      {editing && <PartnerModal partner={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function PartnerModal({ partner, onClose }: { partner: Partner | null; onClose: () => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState<Partial<Partner>>(partner ?? { kind: 'CUSTOMER', name: '' });
  const set = (patch: Partial<Partner>) => setForm({ ...form, ...patch });
  const save = useAccountingAction(() => {
    const body = { name: form.name, kind: form.kind, taxCode: form.taxCode || undefined, address: form.address || undefined, phone: form.phone || undefined, email: form.email || undefined };
    return partner
      ? accountingApi.updatePartner(partner.id, { ...body, isActive: form.isActive } as Partial<Partner>)
      : accountingApi.createPartner({ ...body, code: form.code || undefined } as Partial<Partner>);
  }, 'accounting:common.saved');
  return (
    <Modal open onClose={onClose} preventCloseWhilePending={save.isPending} title={partner ? partner.name : t('accounting:catalog.addPartner')} footer={<Button disabled={!form.name?.trim()} isLoading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>{t('accounting:common.save')}</Button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={t('accounting:catalog.code')} htmlFor="p-code" hint={partner ? undefined : t('accounting:catalog.partnerCodeHint')}>
          <Input id="p-code" value={form.code ?? ''} disabled={!!partner} onChange={(e) => set({ code: e.target.value })} />
        </FormField>
        <FormField label={t('accounting:catalog.kind')} htmlFor="p-kind">
          <Select id="p-kind" value={form.kind} onChange={(e) => set({ kind: e.target.value as PartnerKind })}>
            {KINDS.map((k) => <option key={k} value={k}>{t(`accounting:partnerKind.${k}`)}</option>)}
          </Select>
        </FormField>
        <FormField label={t('accounting:catalog.name')} htmlFor="p-name" className="sm:col-span-2">
          <Input id="p-name" value={form.name ?? ''} onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <FormField label={t('accounting:invoices.taxCode')} htmlFor="p-tax">
          <Input id="p-tax" value={form.taxCode ?? ''} onChange={(e) => set({ taxCode: e.target.value })} />
        </FormField>
        <FormField label={t('accounting:catalog.phone')} htmlFor="p-phone">
          <Input id="p-phone" value={form.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} />
        </FormField>
        <FormField label={t('accounting:invoices.address')} htmlFor="p-addr" className="sm:col-span-2">
          <Input id="p-addr" value={form.address ?? ''} onChange={(e) => set({ address: e.target.value })} />
        </FormField>
        <FormField label={t('accounting:catalog.email')} htmlFor="p-email">
          <Input id="p-email" type="email" value={form.email ?? ''} onChange={(e) => set({ email: e.target.value })} />
        </FormField>
        {partner && <CheckField label={t('accounting:catalog.active')} checked={form.isActive ?? true} onChange={(e) => set({ isActive: e.target.checked })} />}
      </div>
    </Modal>
  );
}

function BanksPanel() {
  const { t } = useTranslation();
  const canClose = usePermissions().includes(PERMISSIONS.ACCOUNTING_CLOSE);
  const accounts = useAccounts().data ?? [];
  const query = useBankAccounts();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<Omit<BankAccount, 'id' | 'isActive'>>({ name: '', accountNumber: '', bankName: '', ledgerAccount: '1121' });
  const save = useAccountingAction(() => accountingApi.createBankAccount(form), 'accounting:common.saved');
  return (
    <Section title={t('accounting:catalog.banks')} action={canClose && <Button size="sm" onClick={() => setAdding(true)}>{t('accounting:catalog.addBank')}</Button>}>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <table className="w-full text-[13px]">
          <thead className="text-text-secondary">
            <tr>
              <Th>{t('accounting:catalog.name')}</Th>
              <Th>{t('accounting:catalog.bankName')}</Th>
              <Th>{t('accounting:catalog.accountNumber')}</Th>
              <Th>{t('accounting:catalog.ledgerAccount')}</Th>
            </tr>
          </thead>
          <tbody>
            {(query.data ?? []).map((b) => (
              <tr key={b.id} className="border-t border-border-subtle">
                <td className="px-2 py-1.5">{b.name}</td>
                <td className="px-2 py-1.5">{b.bankName}</td>
                <td className="px-2 py-1.5 font-mono">{b.accountNumber}</td>
                <td className="px-2 py-1.5 font-mono">{b.ledgerAccount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </QueryState>
      {adding && (
        <Modal open onClose={() => setAdding(false)} preventCloseWhilePending={save.isPending} title={t('accounting:catalog.addBank')} footer={<Button disabled={!form.name || !form.accountNumber || !form.bankName} isLoading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: () => setAdding(false) })}>{t('accounting:common.save')}</Button>}>
          <div className="space-y-3">
            <FormField label={t('accounting:catalog.name')} htmlFor="b-name"><Input id="b-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></FormField>
            <FormField label={t('accounting:catalog.bankName')} htmlFor="b-bank"><Input id="b-bank" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} /></FormField>
            <FormField label={t('accounting:catalog.accountNumber')} htmlFor="b-number"><Input id="b-number" value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} /></FormField>
            <FormField label={t('accounting:catalog.ledgerAccount')} htmlFor="b-ledger"><AccountSelect id="b-ledger" accounts={accounts} prefix="112" value={form.ledgerAccount} onChange={(code) => setForm({ ...form, ledgerAccount: code })} /></FormField>
          </div>
        </Modal>
      )}
    </Section>
  );
}

const MAPPING_KEYS: Array<keyof AccountMapping> = [
  'cash', 'bank', 'receivable', 'payable', 'revenue', 'vatOutput', 'vatInput',
  'salaryExpense', 'salaryPayable', 'socialInsurance', 'healthInsurance', 'unemploymentInsurance', 'unionFee', 'personalIncomeTax',
];

function SettingsPanel() {
  const { t } = useTranslation();
  const canClose = usePermissions().includes(PERMISSIONS.ACCOUNTING_CLOSE);
  const accounts = useAccounts().data ?? [];
  const query = useAccountingSettings();
  const [form, setForm] = useState<AccountingSettings | null>(null);
  useEffect(() => {
    if (query.data) setForm(query.data);
  }, [query.data]);
  const save = useAccountingAction((current: AccountingSettings) => {
    const { openingDate: _opening, ...rest } = current;
    return accountingApi.updateSettings(rest);
  }, 'accounting:common.saved');
  const set = (patch: Partial<AccountingSettings>) => setForm((f) => (f ? { ...f, ...patch } : f));
  return (
    <Section title={t('accounting:catalog.settings')} action={canClose && <Button size="sm" disabled={!form} isLoading={save.isPending} onClick={() => form && save.mutate(form)}>{t('accounting:common.save')}</Button>}>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {form && (
          <div className="space-y-4 text-[13px]">
            <div className="grid gap-3 sm:grid-cols-2">
              {(['companyName', 'taxCode', 'address', 'phone', 'bankInfo', 'invoiceSeries'] as const).map((k) => (
                <FormField key={k} label={t(`accounting:settings.${k}`)} htmlFor={`s-${k}`}>
                  <Input id={`s-${k}`} value={form[k]} disabled={!canClose} onChange={(e) => set({ [k]: e.target.value } as Partial<AccountingSettings>)} />
                </FormField>
              ))}
              <FormField label={t('accounting:settings.defaultVatRate')} htmlFor="s-vat">
                <Select id="s-vat" value={form.defaultVatRate} disabled={!canClose} onChange={(e) => set({ defaultVatRate: Number(e.target.value) })}>
                  {[0, 5, 8, 10].map((r) => <option key={r} value={r}>{r}%</option>)}
                </Select>
              </FormField>
            </div>
            <div>
              <h3 className="mb-1 font-semibold">{t('accounting:settings.mapping')}</h3>
              <p className="mb-2 text-text-secondary">{t('accounting:settings.mappingHint')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {MAPPING_KEYS.map((k) => (
                  <FormField key={k} label={t(`accounting:mapping.${k}`)} htmlFor={`m-${k}`}>
                    <AccountSelect id={`m-${k}`} accounts={accounts} value={form.accountMapping[k]} onChange={(code) => set({ accountMapping: { ...form.accountMapping, [k]: code } })} />
                  </FormField>
                ))}
              </div>
            </div>
          </div>
        )}
      </QueryState>
    </Section>
  );
}
