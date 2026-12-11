import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField, Input } from '@/components/ui/Input';
import { ConfirmDialog } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { PERMISSIONS } from '@/constants/permissions';
import { formatDate, getTodayGmt7DateString } from '@/lib/utils';
import { usePermissions } from '@/stores/auth.store';
import { PageHeader, Section, useMoney } from '@/features/payroll/shared';
import { accountingApi, type OpeningLine } from './api';
import { useAccountingAction, useAccounts, useOpening, usePartners, usePeriods } from './hooks';
import { AccountSelect, AccountingNav, PartnerSelect, StatusBadge, Th } from './shared';

/** 10/12/2026: ky ke toan (khoa so kem ket chuyen, mo lai) va so du dau ky. */
export function PeriodsPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <PageHeader title={t('accounting:periods.title')} subtitle={t('accounting:periods.subtitle')} />
      <AccountingNav />
      <PeriodList />
      <OpeningBalances />
    </div>
  );
}

function PeriodList() {
  const { t } = useTranslation();
  const canClose = usePermissions().includes(PERMISSIONS.ACCOUNTING_CLOSE);
  const query = usePeriods();
  const [confirm, setConfirm] = useState<{ month: string; action: 'close' | 'reopen' } | null>(null);
  const close = useAccountingAction((month: string) => accountingApi.closePeriod(month), 'accounting:periods.closed');
  const reopen = useAccountingAction((month: string) => accountingApi.reopenPeriod(month), 'accounting:periods.reopened');
  return (
    <Section title={t('accounting:periods.list')}>
      <p className="text-[13px] text-text-secondary">{t('accounting:periods.hint')}</p>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {(query.data ?? []).length === 0 ? (
          <EmptyState title={t('accounting:periods.empty')} />
        ) : (
          <table className="w-full text-[13px]">
            <thead className="text-text-secondary">
              <tr>
                <Th>{t('accounting:periods.month')}</Th>
                <Th>{t('accounting:common.status')}</Th>
                <Th right>{t('accounting:periods.posted')}</Th>
                <Th right>{t('accounting:periods.drafts')}</Th>
                <Th>{t('accounting:periods.closedAt')}</Th>
                <Th>{''}</Th>
              </tr>
            </thead>
            <tbody>
              {(query.data ?? []).map((p) => (
                <tr key={p.month} className="border-t border-border-subtle">
                  <td className="px-2 py-2 font-mono">{p.month}</td>
                  <td className="px-2 py-2"><StatusBadge value={p.status} /></td>
                  <td className="px-2 py-2 text-right">{p.posted}</td>
                  <td className={`px-2 py-2 text-right ${p.drafts ? 'text-warning' : ''}`}>{p.drafts}</td>
                  <td className="px-2 py-2">{p.closedAt ? formatDate(p.closedAt) : ''}</td>
                  <td className="px-2 py-2 text-right">
                    {canClose && p.status === 'OPEN' && <Button size="sm" onClick={() => setConfirm({ month: p.month, action: 'close' })}>{t('accounting:periods.close')}</Button>}
                    {canClose && p.status === 'CLOSED' && <Button variant="outline" size="sm" onClick={() => setConfirm({ month: p.month, action: 'reopen' })}>{t('accounting:periods.reopen')}</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </QueryState>
      {confirm && (
        <ConfirmDialog
          open
          onClose={() => setConfirm(null)}
          title={t(`accounting:periods.${confirm.action}Title`, { month: confirm.month })}
          description={t(`accounting:periods.${confirm.action}Description`)}
          confirmLabel={t(`accounting:periods.${confirm.action}`)}
          isLoading={close.isPending || reopen.isPending}
          onConfirm={() => (confirm.action === 'close' ? close : reopen).mutate(confirm.month, { onSuccess: () => setConfirm(null) })}
        />
      )}
    </Section>
  );
}

function OpeningBalances() {
  const { t } = useTranslation();
  const money = useMoney();
  const canClose = usePermissions().includes(PERMISSIONS.ACCOUNTING_CLOSE);
  const accounts = useAccounts().data ?? [];
  const partners = usePartners().data ?? [];
  const query = useOpening();
  const [date, setDate] = useState(`${getTodayGmt7DateString().slice(0, 4)}-01-01`);
  const [lines, setLines] = useState<OpeningLine[]>([]);
  useEffect(() => {
    if (!query.data) return;
    if (query.data.date) setDate(query.data.date);
    setLines(query.data.lines.length ? query.data.lines : [{ accountCode: '', partnerId: null, debit: 0, credit: 0 }]);
  }, [query.data]);
  const update = (i: number, patch: Partial<OpeningLine>) => setLines(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const debit = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const credit = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const save = useAccountingAction(
    () => accountingApi.setOpening({ date, lines: lines.filter((l) => l.accountCode).map((l) => ({ ...l, partnerId: l.partnerId || null, debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 })) }),
    'accounting:periods.openingSaved',
  );
  const tracks = (code: string) => accounts.find((a) => a.code === code)?.tracksPartner;
  return (
    <Section title={t('accounting:periods.opening')} action={canClose && <Button size="sm" disabled={debit !== credit} isLoading={save.isPending} onClick={() => save.mutate(undefined)}>{t('accounting:common.save')}</Button>}>
      <p className="text-[13px] text-text-secondary">{t('accounting:periods.openingHint')}</p>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        <div className="space-y-2 text-[13px]">
          <FormField label={t('accounting:periods.openingDate')} htmlFor="o-date" className="w-48">
            <Input id="o-date" type="date" value={date} disabled={!canClose} onChange={(e) => setDate(e.target.value)} />
          </FormField>
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[2fr_2fr_9rem_9rem_auto] gap-2">
              <AccountSelect accounts={accounts} value={l.accountCode} onChange={(code) => update(i, { accountCode: code, partnerId: tracks(code) ? l.partnerId : null })} ariaLabel={t('accounting:books.account')} />
              {tracks(l.accountCode) ? <PartnerSelect partners={partners} value={l.partnerId ?? ''} onChange={(id) => update(i, { partnerId: id || null })} ariaLabel={t('accounting:vouchers.partner')} /> : <span />}
              <Input type="number" min={0} placeholder={t('accounting:books.debit')} value={l.debit || ''} onChange={(e) => update(i, { debit: Number(e.target.value), credit: 0 })} aria-label={t('accounting:books.debit')} />
              <Input type="number" min={0} placeholder={t('accounting:books.credit')} value={l.credit || ''} onChange={(e) => update(i, { credit: Number(e.target.value), debit: 0 })} aria-label={t('accounting:books.credit')} />
              <Button variant="ghost" size="sm" onClick={() => setLines(lines.filter((_, idx) => idx !== i))}>✕</Button>
            </div>
          ))}
          <div className="flex items-center justify-between">
            <Button variant="outline" size="sm" onClick={() => setLines([...lines, { accountCode: '', partnerId: null, debit: 0, credit: 0 }])}>{t('accounting:vouchers.addLine')}</Button>
            <div className={debit === credit ? '' : 'text-error'}>
              {t('accounting:books.debit')}: <span className="font-mono">{money(debit)}</span> · {t('accounting:books.credit')}: <span className="font-mono">{money(credit)}</span>
            </div>
          </div>
        </div>
      </QueryState>
    </Section>
  );
}
