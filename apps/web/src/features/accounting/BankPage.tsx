import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField, Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { PERMISSIONS } from '@/constants/permissions';
import { extractErrorMessage } from '@/lib/api-client';
import { formatDate, getTodayGmt7DateString } from '@/lib/utils';
import { usePermissions } from '@/stores/auth.store';
import { toast } from '@/stores/toast.store';
import { PageHeader, Section, useMoney } from '@/features/payroll/shared';
import { accountingApi, type StatementLine } from './api';
import { useAccountingAction, useAccounts, useBankAccounts, useBankSummary, usePartners, useStatementLines } from './hooks';
import { AccountSelect, AccountingNav, DateRange, PartnerSelect, StatusBadge, Th, monthStart } from './shared';

/** 10/12/2026: ngan hang - nhap sao ke CSV, tu dong/goi y khop voi chung tu, lap bao co/bao no tu dong sao ke. */
export function BankPage() {
  const { t } = useTranslation();
  const money = useMoney();
  const canManage = usePermissions().includes(PERMISSIONS.ACCOUNTING_MANAGE);
  const accountsQuery = useBankAccounts();
  const bankAccounts = accountsQuery.data ?? [];
  const [selected, setSelected] = useState('');
  const bankAccountId = selected || bankAccounts[0]?.id || '';
  const [status, setStatus] = useState('UNMATCHED');
  const [range, setRange] = useState({ from: monthStart(), to: getTodayGmt7DateString() });
  const summary = useBankSummary(bankAccountId, range.from, range.to);
  const lines = useStatementLines(bankAccountId, status || undefined);
  const [importing, setImporting] = useState(false);
  const [creating, setCreating] = useState<StatementLine | null>(null);
  const autoMatch = useAccountingAction(() => accountingApi.autoMatch(bankAccountId), 'accounting:bank.autoMatched');

  const importFile = async (file: File) => {
    setImporting(true);
    try {
      const result = await accountingApi.importStatement(bankAccountId, await file.text());
      toast.success(t('accounting:bank.imported', result));
      await Promise.all([lines.refetch(), summary.refetch()]);
    } catch (error) {
      toast.error(t('accounting:common.actionFailed'), extractErrorMessage(error));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t('accounting:bank.title')} subtitle={t('accounting:bank.subtitle')} />
      <AccountingNav />
      <QueryState isLoading={accountsQuery.isLoading} isError={accountsQuery.isError} onRetry={() => accountsQuery.refetch()}>
        {bankAccounts.length === 0 ? (
          <EmptyState title={t('accounting:bank.noAccounts')} description={t('accounting:bank.noAccountsHint')} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-72"><Select value={bankAccountId} onChange={(e) => setSelected(e.target.value)} aria-label={t('accounting:bank.account')}>
                {bankAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.bankName} · {a.accountNumber} ({a.ledgerAccount})</option>)}
              </Select></div>
              <DateRange from={range.from} to={range.to} onChange={setRange} />
              {canManage && (
                <>
                  <label className="inline-flex cursor-pointer items-center rounded-radius-sm border border-border-default px-3 py-1.5 text-[13px] hover:bg-bg-subtle">
                    {importing ? t('accounting:bank.importing') : t('accounting:bank.import')}
                    <input type="file" accept=".csv,text/csv" className="hidden" disabled={importing} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f); }} />
                  </label>
                  <Button variant="outline" size="sm" isLoading={autoMatch.isPending} onClick={() => autoMatch.mutate(undefined)}>{t('accounting:bank.autoMatch')}</Button>
                </>
              )}
            </div>
            <p className="text-[12px] text-text-tertiary">{t('accounting:bank.csvHint')}</p>
            {summary.data && (
              <div className="grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-6">
                {([
                  ['statementIn', summary.data.statementIn],
                  ['statementOut', summary.data.statementOut],
                  ['booksIn', summary.data.booksIn],
                  ['booksOut', summary.data.booksOut],
                  ['difference', summary.data.difference],
                ] as const).map(([key, value]) => (
                  <div key={key} className="rounded-radius-sm bg-bg-subtle px-3 py-2">
                    <div className="text-text-secondary">{t(`accounting:bank.${key}`)}</div>
                    <div className={`font-mono text-[15px] font-semibold ${key === 'difference' && value !== 0 ? 'text-error' : ''}`}>{money(value)}</div>
                  </div>
                ))}
                <div className="rounded-radius-sm bg-bg-subtle px-3 py-2">
                  <div className="text-text-secondary">{t('accounting:bank.unmatched')}</div>
                  <div className="font-mono text-[15px] font-semibold">{summary.data.unmatched}</div>
                </div>
              </div>
            )}
            <Section
              title={t('accounting:bank.lines')}
              action={
                <div className="w-44"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('accounting:common.status')}>
                  <option value="">{t('accounting:common.allStatuses')}</option>
                  {['UNMATCHED', 'MATCHED', 'IGNORED'].map((s) => <option key={s} value={s}>{t(`accounting:status.${s}`)}</option>)}
                </Select></div>
              }
            >
              <QueryState isLoading={lines.isLoading} isError={lines.isError} onRetry={() => lines.refetch()}>
                {(lines.data ?? []).length === 0 ? (
                  <EmptyState title={t('accounting:bank.noLines')} />
                ) : (
                  <table className="w-full text-[13px]">
                    <thead className="text-text-secondary">
                      <tr>
                        <Th>{t('accounting:vouchers.date')}</Th>
                        <Th>{t('accounting:vouchers.description')}</Th>
                        <Th>{t('accounting:bank.reference')}</Th>
                        <Th right>{t('accounting:vouchers.amount')}</Th>
                        <Th>{t('accounting:common.status')}</Th>
                        <Th>{t('accounting:bank.actions')}</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {(lines.data ?? []).map((line) => (
                        <StatementRow key={line.id} line={line} canManage={canManage} onCreate={() => setCreating(line)} />
                      ))}
                    </tbody>
                  </table>
                )}
              </QueryState>
            </Section>
          </>
        )}
      </QueryState>
      {creating && <CreateFromLine line={creating} onClose={() => setCreating(null)} />}
    </div>
  );
}

function StatementRow({ line, canManage, onCreate }: { line: StatementLine; canManage: boolean; onCreate: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const match = useAccountingAction((voucherId: string) => accountingApi.matchLine(line.id, voucherId), 'accounting:bank.matched');
  const unmatch = useAccountingAction(() => accountingApi.unmatchLine(line.id), 'accounting:bank.unmatchedDone');
  const ignore = useAccountingAction(() => accountingApi.ignoreLine(line.id), 'accounting:bank.ignored');
  return (
    <tr className="border-t border-border-subtle align-top">
      <td className="px-2 py-2">{formatDate(line.lineDate)}</td>
      <td className="px-2 py-2">{line.description}</td>
      <td className="px-2 py-2 font-mono text-[12px]">{line.reference ?? ''}</td>
      <td className={`px-2 py-2 text-right font-mono ${line.amount < 0 ? 'text-error' : 'text-success'}`}>{money(line.amount)}</td>
      <td className="px-2 py-2"><StatusBadge value={line.status} /></td>
      <td className="px-2 py-2">
        {canManage && line.status === 'UNMATCHED' && (
          <div className="space-y-1">
            {line.candidates.map((c) => (
              <Button key={c.voucherId} variant="outline" size="sm" isLoading={match.isPending} onClick={() => match.mutate(c.voucherId)}>
                {t('accounting:bank.matchWith', { number: c.number ?? '', date: formatDate(c.date) })}
              </Button>
            ))}
            <div className="flex gap-1">
              <Button size="sm" onClick={onCreate}>{t('accounting:bank.createVoucher')}</Button>
              <Button variant="ghost" size="sm" isLoading={ignore.isPending} onClick={() => ignore.mutate(undefined)}>{t('accounting:bank.ignore')}</Button>
            </div>
          </div>
        )}
        {canManage && line.status !== 'UNMATCHED' && (
          <Button variant="ghost" size="sm" isLoading={unmatch.isPending} onClick={() => unmatch.mutate(undefined)}>{t('accounting:bank.unmatch')}</Button>
        )}
      </td>
    </tr>
  );
}

function CreateFromLine({ line, onClose }: { line: StatementLine; onClose: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const accounts = useAccounts().data ?? [];
  const partners = usePartners().data ?? [];
  const incoming = line.amount > 0;
  const [form, setForm] = useState({ counterAccount: incoming ? '131' : '331', partnerId: '', description: line.description });
  const needsPartner = accounts.find((a) => a.code === form.counterAccount)?.tracksPartner;
  const save = useAccountingAction(
    () => accountingApi.voucherFromLine(line.id, { counterAccount: form.counterAccount, partnerId: form.partnerId || undefined, description: form.description || undefined }),
    'accounting:bank.voucherCreated',
  );
  return (
    <Modal
      open
      onClose={onClose}
      preventCloseWhilePending={save.isPending}
      title={incoming ? t('accounting:bank.createBankIn') : t('accounting:bank.createBankOut')}
      footer={<Button disabled={!form.counterAccount || (needsPartner && !form.partnerId)} isLoading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>{t('accounting:vouchers.saveAndPost')}</Button>}
    >
      <div className="space-y-3 text-[13px]">
        <div>{formatDate(line.lineDate)} · <span className="font-mono">{money(line.amount)}</span></div>
        <FormField label={t('accounting:bank.counterAccount')} htmlFor="b-counter" hint={t('accounting:bank.counterHint')}>
          <AccountSelect id="b-counter" accounts={accounts} value={form.counterAccount} onChange={(code) => setForm({ ...form, counterAccount: code })} />
        </FormField>
        {needsPartner && (
          <FormField label={t('accounting:vouchers.partner')} htmlFor="b-partner">
            <PartnerSelect id="b-partner" partners={partners} value={form.partnerId} onChange={(id) => setForm({ ...form, partnerId: id })} />
          </FormField>
        )}
        <FormField label={t('accounting:vouchers.description')} htmlFor="b-desc">
          <Input id="b-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </FormField>
      </div>
    </Modal>
  );
}
