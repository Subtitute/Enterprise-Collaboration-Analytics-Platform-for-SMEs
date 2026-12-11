import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField, Input, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { PERMISSIONS } from '@/constants/permissions';
import { formatDate, getTodayGmt7DateString } from '@/lib/utils';
import { usePermissions } from '@/stores/auth.store';
import { PageHeader, Section, useMoney } from '@/features/payroll/shared';
import { accountingApi, type Account, type Partner, type Voucher, type VoucherInput, type VoucherLine, type VoucherType } from './api';
import { useAccountingAction, useAccounts, usePartners, useVoucher, useVouchers } from './hooks';
import { AccountSelect, AccountingNav, DateRange, PartnerSelect, StatusBadge, Th, monthStart } from './shared';

/**
 * 10/12/2026: chung tu ke toan - tab "Nhap tay" va tab "Tu dong" (sinh tu hoa don, kho, CRM, luong, ngan hang, ket
 * chuyen) tach rieng de khong lan voi so lieu tu nhap; chung tu tu dong o trang thai nhap cho ke toan ghi so hoac bo qua.
 */
export function VouchersPage() {
  const { t } = useTranslation();
  const canManage = usePermissions().includes(PERMISSIONS.ACCOUNTING_MANAGE);
  const [origin, setOrigin] = useState<'manual' | 'auto'>('manual');
  const [editing, setEditing] = useState<Voucher | 'new' | null>(null);
  return (
    <div className="space-y-5">
      <PageHeader
        title={t('accounting:page.title')}
        subtitle={t('accounting:page.subtitle')}
        action={canManage && <Button onClick={() => setEditing('new')}>{t('accounting:vouchers.create')}</Button>}
      />
      <AccountingNav />
      <Tabs
        tabs={[
          { value: 'manual', label: t('accounting:vouchers.manual') },
          { value: 'auto', label: t('accounting:vouchers.auto') },
        ]}
        value={origin}
        onChange={(value) => setOrigin(value as 'manual' | 'auto')}
      />
      {origin === 'auto' && <p className="text-[13px] text-text-secondary">{t('accounting:vouchers.autoHint')}</p>}
      <VoucherList key={origin} origin={origin} onEdit={setEditing} />
      {editing && <VoucherForm voucher={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function VoucherList({ origin, onEdit }: { origin: 'manual' | 'auto'; onEdit: (v: Voucher) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const [range, setRange] = useState({ from: origin === 'auto' ? '' : monthStart(), to: '' });
  const [status, setStatus] = useState(origin === 'auto' ? 'DRAFT' : '');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const params = { origin, status: status || undefined, from: range.from || undefined, to: range.to || undefined, q: q || undefined, page, limit: 50 };
  const query = useVouchers(params);
  const vouchers = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;
  return (
    <Section title={t('accounting:vouchers.list')}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-44"><Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label={t('accounting:common.status')}>
          <option value="">{t('accounting:common.allStatuses')}</option>
          {['DRAFT', 'POSTED', 'VOID', 'DISMISSED'].map((s) => (
            <option key={s} value={s}>{t(`accounting:status.${s}`)}</option>
          ))}
        </Select></div>
        <DateRange from={range.from} to={range.to} onChange={(r) => { setRange(r); setPage(1); }} />
        <div className="w-56"><Input placeholder={t('accounting:common.search')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
      </div>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {vouchers.length === 0 ? (
          <EmptyState title={t('accounting:vouchers.empty')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-text-secondary">
                <tr>
                  <Th>{t('accounting:vouchers.date')}</Th>
                  <Th>{t('accounting:vouchers.number')}</Th>
                  <Th>{t('accounting:vouchers.type')}</Th>
                  <Th>{t('accounting:vouchers.description')}</Th>
                  {origin === 'auto' && <Th>{t('accounting:vouchers.source')}</Th>}
                  <Th right>{t('accounting:vouchers.amount')}</Th>
                  <Th>{t('accounting:common.status')}</Th>
                </tr>
              </thead>
              <tbody>
                {vouchers.map((v) => (
                  <tr key={v.id} className="cursor-pointer border-t border-border-subtle hover:bg-bg-subtle" onClick={() => setOpenId(v.id)}>
                    <td className="px-2 py-2">{formatDate(v.voucherDate)}</td>
                    <td className="px-2 py-2 font-mono">{v.number ?? '—'}</td>
                    <td className="px-2 py-2">{t(`accounting:voucherType.${v.type}`)}</td>
                    <td className="px-2 py-2">{v.description}</td>
                    {origin === 'auto' && <td className="px-2 py-2">{t(`accounting:source.${v.source}`)}</td>}
                    <td className="px-2 py-2 text-right font-mono">{money(v.totalAmount)}</td>
                    <td className="px-2 py-2"><StatusBadge value={v.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total > 50 && (
          <div className="flex items-center justify-end gap-2 text-[13px]">
            <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>‹</Button>
            <span>{t('accounting:common.page', { page, pages: Math.ceil(total / 50) })}</span>
            <Button variant="outline" size="sm" disabled={page * 50 >= total} onClick={() => setPage(page + 1)}>›</Button>
          </div>
        )}
      </QueryState>
      {openId && <VoucherDetail id={openId} onClose={() => setOpenId(null)} onEdit={(v) => { setOpenId(null); onEdit(v); }} />}
    </Section>
  );
}

const DEFAULT_LINE: Record<string, [string, string]> = {
  RECEIPT: ['1111', '131'],
  PAYMENT: ['331', '1111'],
  BANK_IN: ['1121', '131'],
  BANK_OUT: ['331', '1121'],
  SALES: ['131', '5111'],
  PURCHASE: ['156', '331'],
  GENERAL: ['', ''],
};

const MANUAL_TYPES: VoucherType[] = ['RECEIPT', 'PAYMENT', 'BANK_IN', 'BANK_OUT', 'SALES', 'PURCHASE', 'GENERAL'];

function VoucherForm({ voucher, onClose }: { voucher: Voucher | null; onClose: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const accounts = useAccounts().data ?? [];
  const partners = usePartners().data ?? [];
  const [form, setForm] = useState<VoucherInput>(() => ({
    type: voucher?.type ?? 'RECEIPT',
    date: voucher?.voucherDate ?? getTodayGmt7DateString(),
    description: voucher?.description ?? '',
    partnerId: voucher?.partnerId ?? undefined,
    lines: voucher?.lines ?? [{ debitAccount: '1111', creditAccount: '131', amount: 0 }],
  }));
  const lines = form.lines;
  const set = (patch: Partial<VoucherInput>) => setForm((f) => ({ ...f, ...patch }));
  const total = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const save = useAccountingAction(
    (post: boolean) => {
      const body = { ...form, lines: lines.map((l) => ({ debitAccount: l.debitAccount, creditAccount: l.creditAccount, amount: Number(l.amount), description: l.description || undefined })), post };
      return voucher ? accountingApi.updateVoucher(voucher.id, body) : accountingApi.createVoucher(body);
    },
    'accounting:vouchers.saved',
  );
  const valid = form.description.trim() && lines.length > 0 && lines.every((l) => l.debitAccount && l.creditAccount && Number(l.amount) > 0);
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      preventCloseWhilePending={save.isPending}
      title={voucher ? t('accounting:vouchers.edit') : t('accounting:vouchers.create')}
      footer={
        <>
          <Button variant="outline" disabled={!valid} isLoading={save.isPending} onClick={() => save.mutate(false, { onSuccess: onClose })}>{t('accounting:vouchers.saveDraft')}</Button>
          <Button disabled={!valid} isLoading={save.isPending} onClick={() => save.mutate(true, { onSuccess: onClose })}>{t('accounting:vouchers.saveAndPost')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label={t('accounting:vouchers.type')} htmlFor="v-type">
            <Select
              id="v-type"
              value={form.type}
              onChange={(e) => {
                const type = e.target.value as VoucherType;
                const [debitAccount, creditAccount] = DEFAULT_LINE[type];
                set({ type, lines: lines.length === 1 && !lines[0].amount ? [{ debitAccount, creditAccount, amount: 0 }] : lines });
              }}
            >
              {MANUAL_TYPES.map((type) => <option key={type} value={type}>{t(`accounting:voucherType.${type}`)}</option>)}
            </Select>
          </FormField>
          <FormField label={t('accounting:vouchers.date')} htmlFor="v-date">
            <Input id="v-date" type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
          </FormField>
          <FormField label={t('accounting:vouchers.partner')} htmlFor="v-partner" hint={t('accounting:vouchers.partnerHint')}>
            <PartnerSelect id="v-partner" partners={partners} value={form.partnerId ?? ''} onChange={(id) => set({ partnerId: id || undefined })} />
          </FormField>
        </div>
        <FormField label={t('accounting:vouchers.description')} htmlFor="v-desc">
          <Textarea id="v-desc" rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </FormField>
        <LinesEditor accounts={accounts} lines={lines} onChange={(next) => set({ lines: next })} />
        <div className="text-right text-[14px] font-semibold">{t('accounting:vouchers.total')}: <span className="font-mono">{money(total)}</span></div>
      </div>
    </Modal>
  );
}

function LinesEditor({ accounts, lines, onChange }: { accounts: Account[]; lines: VoucherLine[]; onChange: (lines: VoucherLine[]) => void }) {
  const { t } = useTranslation();
  const update = (index: number, patch: Partial<VoucherLine>) => onChange(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_1fr_9rem_1fr_auto] gap-2 text-[12px] font-medium text-text-secondary">
        <span>{t('accounting:vouchers.debit')}</span>
        <span>{t('accounting:vouchers.credit')}</span>
        <span>{t('accounting:vouchers.amount')}</span>
        <span>{t('accounting:vouchers.lineNote')}</span>
        <span />
      </div>
      {lines.map((line, index) => (
        <div key={index} className="grid grid-cols-[1fr_1fr_9rem_1fr_auto] gap-2">
          <AccountSelect accounts={accounts} value={line.debitAccount} onChange={(code) => update(index, { debitAccount: code })} ariaLabel={t('accounting:vouchers.debit')} />
          <AccountSelect accounts={accounts} value={line.creditAccount} onChange={(code) => update(index, { creditAccount: code })} ariaLabel={t('accounting:vouchers.credit')} />
          <Input type="number" min={0} value={line.amount || ''} onChange={(e) => update(index, { amount: Number(e.target.value) })} aria-label={t('accounting:vouchers.amount')} />
          <Input value={line.description ?? ''} onChange={(e) => update(index, { description: e.target.value })} aria-label={t('accounting:vouchers.lineNote')} />
          <Button variant="ghost" size="sm" disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, i) => i !== index))}>✕</Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...lines, { debitAccount: lines[lines.length - 1]?.debitAccount ?? '', creditAccount: '', amount: 0 }])}>
        {t('accounting:vouchers.addLine')}
      </Button>
    </div>
  );
}

function VoucherDetail({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (v: Voucher) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const canManage = usePermissions().includes(PERMISSIONS.ACCOUNTING_MANAGE);
  const query = useVoucher(id);
  const partners = usePartners().data;
  const partnerName = useMemo(() => new Map<string, Partner>((partners ?? []).map((p) => [p.id, p])), [partners]);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const post = useAccountingAction(() => accountingApi.postVoucher(id), 'accounting:vouchers.posted');
  const remove = useAccountingAction(() => accountingApi.deleteVoucher(id), 'accounting:vouchers.removed');
  const voidVoucher = useAccountingAction(() => accountingApi.voidVoucher(id, reason), 'accounting:vouchers.voided');
  const v = query.data;
  const pending = post.isPending || remove.isPending || voidVoucher.isPending;
  return (
    <Modal open onClose={onClose} size="lg" preventCloseWhilePending={pending} title={v ? `${t(`accounting:voucherType.${v.type}`)} ${v.number ?? ''}` : ''}>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {v && (
          <div className="space-y-4 text-[13px]">
            <div className="grid gap-2 sm:grid-cols-2">
              <div><span className="text-text-secondary">{t('accounting:vouchers.date')}: </span>{formatDate(v.voucherDate)}</div>
              <div><span className="text-text-secondary">{t('accounting:common.status')}: </span><StatusBadge value={v.status} /></div>
              <div><span className="text-text-secondary">{t('accounting:vouchers.source')}: </span>{t(`accounting:source.${v.source}`)}</div>
              <div><span className="text-text-secondary">{t('accounting:vouchers.partner')}: </span>{v.partnerId ? partnerName.get(v.partnerId)?.name ?? '—' : '—'}</div>
              <div className="sm:col-span-2"><span className="text-text-secondary">{t('accounting:vouchers.description')}: </span>{v.description}</div>
              {v.voidReason && <div className="sm:col-span-2 text-error">{t('accounting:vouchers.voidReason')}: {v.voidReason}</div>}
            </div>
            <table className="w-full">
              <thead className="text-text-secondary">
                <tr>
                  <Th>{t('accounting:vouchers.lineNote')}</Th>
                  <Th>{t('accounting:vouchers.debit')}</Th>
                  <Th>{t('accounting:vouchers.credit')}</Th>
                  <Th right>{t('accounting:vouchers.amount')}</Th>
                </tr>
              </thead>
              <tbody>
                {(v.lines ?? []).map((l) => (
                  <tr key={l.id} className="border-t border-border-subtle">
                    <td className="px-2 py-1.5">{l.description ?? v.description}</td>
                    <td className="px-2 py-1.5 font-mono">{l.debitAccount}{l.debitPartnerId && <span className="ml-1 font-sans text-text-tertiary">({partnerName.get(l.debitPartnerId)?.code})</span>}</td>
                    <td className="px-2 py-1.5 font-mono">{l.creditAccount}{l.creditPartnerId && <span className="ml-1 font-sans text-text-tertiary">({partnerName.get(l.creditPartnerId)?.code})</span>}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{money(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {canManage && v.status === 'DRAFT' && (
              <div className="flex flex-wrap justify-end gap-2">
                {v.source === 'MANUAL' && <Button variant="outline" onClick={() => onEdit({ ...v })}>{t('accounting:common.edit')}</Button>}
                <Button variant="outline" isLoading={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: onClose })}>
                  {v.source === 'MANUAL' ? t('accounting:common.delete') : t('accounting:vouchers.dismiss')}
                </Button>
                <Button isLoading={post.isPending} onClick={() => post.mutate(undefined, { onSuccess: onClose })}>{t('accounting:vouchers.post')}</Button>
              </div>
            )}
            {canManage && v.status === 'POSTED' && v.type !== 'CLOSING' && v.source !== 'INVOICE' && (
              voiding ? (
                <div className="space-y-2">
                  <FormField label={t('accounting:vouchers.voidReason')} htmlFor="v-void">
                    <Input id="v-void" value={reason} onChange={(e) => setReason(e.target.value)} />
                  </FormField>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setVoiding(false)}>{t('accounting:common.cancel')}</Button>
                    <Button variant="danger" disabled={!reason.trim()} isLoading={voidVoucher.isPending} onClick={() => voidVoucher.mutate(undefined, { onSuccess: onClose })}>{t('accounting:vouchers.void')}</Button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end"><Button variant="outline" onClick={() => setVoiding(true)}>{t('accounting:vouchers.void')}</Button></div>
              )
            )}
          </div>
        )}
      </QueryState>
    </Modal>
  );
}
