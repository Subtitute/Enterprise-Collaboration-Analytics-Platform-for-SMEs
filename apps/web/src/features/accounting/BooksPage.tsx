import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { exportElementToPdf } from '@/lib/pdf-export';
import { cn, formatDate, getTodayGmt7DateString } from '@/lib/utils';
import { PageHeader, Section, useMoney } from '@/features/payroll/shared';
import { accountingApi, type FinancialReport } from './api';
import { ACCOUNTING_KEY, useAccounts, useAccountingSettings, usePartners } from './hooks';
import { AccountSelect, AccountingNav, DateRange, PartnerSelect, Th, monthStart } from './shared';

type BookTab = 'journal' | 'ledger' | 'partners' | 'trial' | 'balanceSheet' | 'income';
const TABS: BookTab[] = ['journal', 'ledger', 'partners', 'trial', 'balanceSheet', 'income'];

/** 10/12/2026: so sach (nhat ky chung, so cai, cong no) va bao cao (can doi tai khoan, B01a-DNN, B02-DNN). */
export function BooksPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<BookTab>('journal');
  const [range, setRange] = useState({ from: monthStart(), to: getTodayGmt7DateString() });
  return (
    <div className="space-y-5">
      <PageHeader title={t('accounting:books.title')} subtitle={t('accounting:books.subtitle')} />
      <AccountingNav />
      <Tabs tabs={TABS.map((value) => ({ value, label: t(`accounting:books.${value}`) }))} value={tab} onChange={(value) => setTab(value as BookTab)} />
      {tab !== 'balanceSheet' && <DateRange from={range.from} to={range.to} onChange={setRange} />}
      {tab === 'journal' && <Journal {...range} />}
      {tab === 'ledger' && <Ledger {...range} />}
      {tab === 'partners' && <PartnerBalances {...range} />}
      {tab === 'trial' && <TrialBalanceView {...range} />}
      {tab === 'balanceSheet' && <BalanceSheet />}
      {tab === 'income' && <IncomeStatement {...range} />}
    </div>
  );
}

const useReport = <T,>(name: string, params: object, fn: () => Promise<T>, enabled = true) =>
  useQuery({ queryKey: [...ACCOUNTING_KEY, 'report', name, params], queryFn: fn, enabled });

function Journal({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation();
  const money = useMoney();
  const [page, setPage] = useState(1);
  const query = useReport('journal', { from, to, page }, () => accountingApi.journal({ from, to, page, limit: 200 }));
  const total = query.data?.meta.total ?? 0;
  return (
    <Section title={t('accounting:books.journal')}>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {(query.data?.data ?? []).length === 0 ? (
          <EmptyState title={t('accounting:books.empty')} />
        ) : (
          <table className="w-full text-[13px]">
            <thead className="text-text-secondary">
              <tr>
                <Th>{t('accounting:vouchers.date')}</Th>
                <Th>{t('accounting:vouchers.number')}</Th>
                <Th>{t('accounting:vouchers.description')}</Th>
                <Th>{t('accounting:vouchers.debit')}</Th>
                <Th>{t('accounting:vouchers.credit')}</Th>
                <Th right>{t('accounting:vouchers.amount')}</Th>
              </tr>
            </thead>
            <tbody>
              {(query.data?.data ?? []).map((r, i) => (
                <tr key={`${r.voucherId}-${i}`} className="border-t border-border-subtle">
                  <td className="px-2 py-1.5">{formatDate(r.date)}</td>
                  <td className="px-2 py-1.5 font-mono">{r.number}</td>
                  <td className="px-2 py-1.5">{r.lineDescription ?? r.description}</td>
                  <td className="px-2 py-1.5 font-mono">{r.debitAccount}</td>
                  <td className="px-2 py-1.5 font-mono">{r.creditAccount}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{money(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {total > 200 && (
          <div className="flex justify-end gap-2 text-[13px]">
            <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>‹</Button>
            <span>{t('accounting:common.page', { page, pages: Math.ceil(total / 200) })}</span>
            <Button variant="outline" size="sm" disabled={page * 200 >= total} onClick={() => setPage(page + 1)}>›</Button>
          </div>
        )}
      </QueryState>
    </Section>
  );
}

function Ledger({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation();
  const money = useMoney();
  const accounts = useAccounts().data ?? [];
  const partners = usePartners().data ?? [];
  const [account, setAccount] = useState('1111');
  const [partnerId, setPartnerId] = useState('');
  const query = useReport('ledger', { account, partnerId, from, to }, () => accountingApi.ledger({ account, from, to, partnerId: partnerId || undefined }), !!account);
  const accountOptions = accounts.filter((a) => a.isActive);
  return (
    <Section
      title={t('accounting:books.ledger')}
      action={
        <div className="flex flex-wrap gap-2">
          <select className="h-9 rounded-radius-sm border border-border-default px-2 text-[13px]" value={account} onChange={(e) => setAccount(e.target.value)} aria-label={t('accounting:books.account')}>
            {accountOptions.map((a) => <option key={a.code} value={a.code}>{' '.repeat((a.level - 1) * 2)}{a.code} - {a.name}</option>)}
          </select>
          <div className="w-56"><PartnerSelect partners={partners} value={partnerId} onChange={setPartnerId} ariaLabel={t('accounting:vouchers.partner')} /></div>
        </div>
      }
    >
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {query.data && (
          <table className="w-full text-[13px]">
            <thead className="text-text-secondary">
              <tr>
                <Th>{t('accounting:vouchers.date')}</Th>
                <Th>{t('accounting:vouchers.number')}</Th>
                <Th>{t('accounting:vouchers.description')}</Th>
                <Th>{t('accounting:books.counterAccount')}</Th>
                <Th right>{t('accounting:books.debit')}</Th>
                <Th right>{t('accounting:books.credit')}</Th>
                <Th right>{t('accounting:books.balance')}</Th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-bg-subtle font-medium">
                <td className="px-2 py-1.5" colSpan={6}>{t('accounting:books.openingBalance')}</td>
                <td className="px-2 py-1.5 text-right font-mono">{money(query.data.openingBalance)}</td>
              </tr>
              {query.data.rows.map((r, i) => (
                <tr key={`${r.voucherId}-${i}`} className="border-t border-border-subtle">
                  <td className="px-2 py-1.5">{formatDate(r.date)}</td>
                  <td className="px-2 py-1.5 font-mono">{r.number}</td>
                  <td className="px-2 py-1.5">{r.description}</td>
                  <td className="px-2 py-1.5 font-mono">{r.counterAccount}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{r.debit ? money(r.debit) : ''}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{r.credit ? money(r.credit) : ''}</td>
                  <td className="px-2 py-1.5 text-right font-mono">{money(r.balance)}</td>
                </tr>
              ))}
              <tr className="border-t border-border-default bg-bg-subtle font-semibold">
                <td className="px-2 py-1.5" colSpan={4}>{t('accounting:books.totalsAndClosing')}</td>
                <td className="px-2 py-1.5 text-right font-mono">{money(query.data.totalDebit)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{money(query.data.totalCredit)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{money(query.data.closingBalance)}</td>
              </tr>
            </tbody>
          </table>
        )}
      </QueryState>
    </Section>
  );
}

function SixColumns({ rows, totals, label }: { rows: Array<{ key: string; label: React.ReactNode; level?: number; values: number[] }>; totals?: number[]; label: string }) {
  const { t } = useTranslation();
  const money = useMoney();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead className="text-text-secondary">
          <tr>
            <Th>{label}</Th>
            <Th right>{t('accounting:books.openingDebit')}</Th>
            <Th right>{t('accounting:books.openingCredit')}</Th>
            <Th right>{t('accounting:books.debit')}</Th>
            <Th right>{t('accounting:books.credit')}</Th>
            <Th right>{t('accounting:books.closingDebit')}</Th>
            <Th right>{t('accounting:books.closingCredit')}</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={cn('border-t border-border-subtle', r.level === 1 && 'font-medium')}>
              <td className="px-2 py-1.5" style={{ paddingLeft: `${((r.level ?? 1) - 1) * 16 + 8}px` }}>{r.label}</td>
              {r.values.map((v, i) => <td key={i} className="px-2 py-1.5 text-right font-mono">{v ? money(v) : ''}</td>)}
            </tr>
          ))}
          {totals && (
            <tr className="border-t border-border-default bg-bg-subtle font-semibold">
              <td className="px-2 py-1.5">{t('accounting:books.total')}</td>
              {totals.map((v, i) => <td key={i} className="px-2 py-1.5 text-right font-mono">{money(v)}</td>)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function PartnerBalances({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation();
  const accounts = useAccounts().data ?? [];
  const [account, setAccount] = useState('131');
  const query = useReport('partners', { account, from, to }, () => accountingApi.partnerBalances({ account, from, to }), !!account);
  const rows = query.data?.rows ?? [];
  const sum = (k: keyof (typeof rows)[number]) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  return (
    <Section title={t('accounting:books.partners')} action={<div className="w-72"><AccountSelect accounts={accounts.filter((a) => a.tracksPartner)} value={account} onChange={setAccount} ariaLabel={t('accounting:books.account')} /></div>}>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {rows.length === 0 ? (
          <EmptyState title={t('accounting:books.empty')} />
        ) : (
          <SixColumns
            label={t('accounting:vouchers.partner')}
            rows={rows.map((r) => ({
              key: r.partnerId ?? 'none',
              label: r.partnerCode ? `${r.partnerCode} - ${r.partnerName}` : '—',
              values: [r.openingDebit, r.openingCredit, r.debit, r.credit, r.closingDebit, r.closingCredit],
            }))}
            totals={(['openingDebit', 'openingCredit', 'debit', 'credit', 'closingDebit', 'closingCredit'] as const).map(sum)}
          />
        )}
      </QueryState>
    </Section>
  );
}

function TrialBalanceView({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const query = useReport('trial', { from, to }, () => accountingApi.trialBalance({ from, to }));
  const data = query.data;
  return (
    <Section title={t('accounting:books.trial')} action={<Button variant="outline" size="sm" onClick={() => ref.current && exportElementToPdf(ref.current, `can-doi-tai-khoan-${from}-${to}.pdf`)}>{t('accounting:invoices.pdf')}</Button>}>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {data && (
          <div ref={ref} className="bg-white">
            {data.totals.closingDebit !== data.totals.closingCredit && <p className="text-error text-[13px]">{t('accounting:books.unbalanced')}</p>}
            <SixColumns
              label={t('accounting:books.account')}
              rows={data.rows.map((r) => ({
                key: r.code,
                level: r.level,
                label: `${r.code} - ${r.name}`,
                values: [r.openingDebit, r.openingCredit, r.debit, r.credit, r.closingDebit, r.closingCredit],
              }))}
              totals={[data.totals.openingDebit, data.totals.openingCredit, data.totals.debit, data.totals.credit, data.totals.closingDebit, data.totals.closingCredit]}
            />
          </div>
        )}
      </QueryState>
    </Section>
  );
}

function FinancialStatement({ report, currentLabel, previousLabel, period }: { report: FinancialReport; currentLabel: string; previousLabel: string; period: string }) {
  const { t } = useTranslation();
  const money = useMoney();
  const settings = useAccountingSettings().data;
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Section title={`${report.title} (${report.form})`} action={<Button variant="outline" size="sm" onClick={() => ref.current && exportElementToPdf(ref.current, `${report.form}-${period}.pdf`)}>{t('accounting:invoices.pdf')}</Button>}>
      <div ref={ref} className="space-y-2 bg-white p-2 text-[13px] text-black">
        <div className="flex justify-between">
          <div>{settings?.companyName} {settings?.taxCode && `· ${t('accounting:invoices.taxCode')}: ${settings.taxCode}`}</div>
          <div>{t('accounting:books.form', { form: report.form })}</div>
        </div>
        <div className="text-center text-[16px] font-bold uppercase">{report.title}</div>
        <div className="text-center">{period}</div>
        <table className="w-full">
          <thead className="text-text-secondary">
            <tr>
              <Th>{t('accounting:books.item')}</Th>
              <Th>{t('accounting:books.code')}</Th>
              <Th right>{currentLabel}</Th>
              <Th right>{previousLabel}</Th>
            </tr>
          </thead>
          <tbody>
            {report.lines.map((l) => (
              <tr key={l.code} className={cn('border-t border-border-subtle', l.bold && 'font-semibold')}>
                <td className="px-2 py-1.5">{l.label}</td>
                <td className="px-2 py-1.5 font-mono">{l.code}</td>
                <td className="px-2 py-1.5 text-right font-mono">{money(l.amount)}</td>
                <td className="px-2 py-1.5 text-right font-mono">{money(l.previousAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function BalanceSheet() {
  const { t } = useTranslation();
  const [date, setDate] = useState(getTodayGmt7DateString());
  const query = useReport('balance', { date }, () => accountingApi.balanceSheet(date));
  return (
    <div className="space-y-3">
      <div className="w-40"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t('accounting:books.date')} /></div>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {query.data && (
          <FinancialStatement report={query.data} currentLabel={t('accounting:books.endOfPeriod')} previousLabel={t('accounting:books.startOfYear')} period={t('accounting:books.asOf', { date: formatDate(date) })} />
        )}
      </QueryState>
    </div>
  );
}

function IncomeStatement({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation();
  const query = useReport('income', { from, to }, () => accountingApi.incomeStatement({ from, to }));
  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
      {query.data && (
        <FinancialStatement report={query.data} currentLabel={t('accounting:books.thisPeriod')} previousLabel={t('accounting:books.samePeriodLastYear')} period={`${formatDate(from)} - ${formatDate(to)}`} />
      )}
    </QueryState>
  );
}
