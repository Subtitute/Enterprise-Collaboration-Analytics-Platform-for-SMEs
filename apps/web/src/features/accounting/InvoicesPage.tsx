import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField, Input, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { QueryState } from '@/components/ui/QueryState';
import { Tabs } from '@/components/ui/Tabs';
import { PERMISSIONS } from '@/constants/permissions';
import { exportElementToPdf } from '@/lib/pdf-export';
import { formatDate, getTodayGmt7DateString } from '@/lib/utils';
import { usePermissions } from '@/stores/auth.store';
import { PageHeader, Section, useMoney } from '@/features/payroll/shared';
import { accountingApi, type Invoice, type InvoiceInput, type InvoiceLine } from './api';
import { useAccountingAction, useAccountingSettings, useAccounts, useAging, useInvoices, usePartners } from './hooks';
import { AccountSelect, AccountingNav, PartnerSelect, StatusBadge, Th } from './shared';

/** 10/12/2026: hoa don ban hang - nhap tay va hoa don nhap tu CRM/kho (tach tab), in PDF, thu tien, tuoi no. */
export function InvoicesPage() {
  const { t } = useTranslation();
  const canManage = usePermissions().includes(PERMISSIONS.ACCOUNTING_MANAGE);
  const [origin, setOrigin] = useState<'manual' | 'auto'>('manual');
  const [editing, setEditing] = useState<Invoice | 'new' | null>(null);
  return (
    <div className="space-y-5">
      <PageHeader
        title={t('accounting:invoices.title')}
        subtitle={t('accounting:invoices.subtitle')}
        action={canManage && <Button onClick={() => setEditing('new')}>{t('accounting:invoices.create')}</Button>}
      />
      <AccountingNav />
      <Tabs
        tabs={[
          { value: 'manual', label: t('accounting:invoices.manual') },
          { value: 'auto', label: t('accounting:invoices.auto') },
        ]}
        value={origin}
        onChange={(value) => setOrigin(value as 'manual' | 'auto')}
      />
      {origin === 'auto' && <p className="text-[13px] text-text-secondary">{t('accounting:invoices.autoHint')}</p>}
      <InvoiceList key={origin} origin={origin} onEdit={setEditing} />
      <AgingSection />
      {editing && <InvoiceForm invoice={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function InvoiceList({ origin, onEdit }: { origin: 'manual' | 'auto'; onEdit: (invoice: Invoice) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const [status, setStatus] = useState(origin === 'auto' ? 'DRAFT' : '');
  const [open, setOpen] = useState<Invoice | null>(null);
  const query = useInvoices({ origin, status: status || undefined, limit: 100 });
  const invoices = query.data?.data ?? [];
  return (
    <Section
      title={t('accounting:invoices.list')}
      action={
        <div className="w-44"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('accounting:common.status')}>
          <option value="">{t('accounting:common.allStatuses')}</option>
          {['DRAFT', 'ISSUED', 'CANCELLED'].map((s) => <option key={s} value={s}>{t(`accounting:status.${s}`)}</option>)}
        </Select></div>
      }
    >
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {invoices.length === 0 ? (
          <EmptyState title={t('accounting:invoices.empty')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-text-secondary">
                <tr>
                  <Th>{t('accounting:invoices.number')}</Th>
                  <Th>{t('accounting:invoices.date')}</Th>
                  <Th>{t('accounting:invoices.buyer')}</Th>
                  {origin === 'auto' && <Th>{t('accounting:vouchers.source')}</Th>}
                  <Th right>{t('accounting:invoices.total')}</Th>
                  <Th right>{t('accounting:invoices.paid')}</Th>
                  <Th>{t('accounting:common.status')}</Th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="cursor-pointer border-t border-border-subtle hover:bg-bg-subtle" onClick={() => setOpen(inv)}>
                    <td className="px-2 py-2 font-mono">{inv.displayNumber ?? '—'}</td>
                    <td className="px-2 py-2">{formatDate(inv.invoiceDate)}</td>
                    <td className="px-2 py-2">{inv.buyerName}</td>
                    {origin === 'auto' && <td className="px-2 py-2">{t(`accounting:source.${inv.source}`)}</td>}
                    <td className="px-2 py-2 text-right font-mono">{money(inv.total)}</td>
                    <td className="px-2 py-2 text-right font-mono">{inv.status === 'ISSUED' ? money(inv.paidAmount) : '—'}</td>
                    <td className="px-2 py-2 space-x-1">
                      <StatusBadge value={inv.status} />
                      {inv.paymentStatus && <StatusBadge value={inv.paymentStatus} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
      {open && <InvoiceDetail invoice={open} onClose={() => setOpen(null)} onEdit={(inv) => { setOpen(null); onEdit(inv); }} />}
    </Section>
  );
}

const emptyLine = (vatRate: number): InvoiceLine => ({ description: '', unit: '', quantity: 1, unitPrice: 0, vatRate });

function InvoiceForm({ invoice, onClose }: { invoice: Invoice | null; onClose: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const settings = useAccountingSettings().data;
  const accounts = useAccounts().data ?? [];
  const partners = usePartners().data ?? [];
  const [form, setForm] = useState<InvoiceInput>(() => ({
    invoiceDate: invoice?.invoiceDate ?? getTodayGmt7DateString(),
    dueDate: invoice?.dueDate ?? undefined,
    partnerId: invoice?.partnerId ?? '',
    revenueAccount: invoice?.revenueAccount,
    note: invoice?.note ?? '',
    lines: invoice?.lines ?? [emptyLine(10)],
  }));
  const set = (patch: Partial<InvoiceInput>) => setForm((f) => ({ ...f, ...patch }));
  const updateLine = (i: number, patch: Partial<InvoiceLine>) => set({ lines: form.lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)) });
  const subtotal = form.lines.reduce((s, l) => s + Math.round(l.quantity * l.unitPrice), 0);
  const vat = form.lines.reduce((s, l) => s + Math.round((l.quantity * l.unitPrice * l.vatRate) / 100), 0);
  const save = useAccountingAction(() => {
    const body = { ...form, dueDate: form.dueDate || undefined, note: form.note || undefined, lines: form.lines.map((l) => ({ ...l, unit: l.unit || null })) };
    return invoice ? accountingApi.updateInvoice(invoice.id, body) : accountingApi.createInvoice(body);
  }, 'accounting:invoices.saved');
  const valid = form.partnerId && form.lines.length > 0 && form.lines.every((l) => l.description.trim() && l.quantity > 0 && l.unitPrice >= 0);
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      preventCloseWhilePending={save.isPending}
      title={invoice ? t('accounting:invoices.edit') : t('accounting:invoices.create')}
      footer={<Button disabled={!valid} isLoading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onClose })}>{t('accounting:common.save')}</Button>}
    >
      <div className="space-y-3 text-[13px]">
        <div className="grid gap-3 sm:grid-cols-4">
          <FormField label={t('accounting:invoices.buyer')} htmlFor="i-partner" className="sm:col-span-2">
            <PartnerSelect id="i-partner" partners={partners} value={form.partnerId} onChange={(id) => set({ partnerId: id })} />
          </FormField>
          <FormField label={t('accounting:invoices.date')} htmlFor="i-date">
            <Input id="i-date" type="date" value={form.invoiceDate} onChange={(e) => set({ invoiceDate: e.target.value })} />
          </FormField>
          <FormField label={t('accounting:invoices.dueDate')} htmlFor="i-due">
            <Input id="i-due" type="date" value={form.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value })} />
          </FormField>
        </div>
        <FormField label={t('accounting:invoices.revenueAccount')} htmlFor="i-rev" hint={t('accounting:invoices.revenueHint', { code: settings?.accountMapping.revenue ?? '5111' })}>
          <AccountSelect id="i-rev" accounts={accounts} prefix="5" value={form.revenueAccount ?? ''} onChange={(code) => set({ revenueAccount: code || undefined })} />
        </FormField>
        <div className="grid grid-cols-[2fr_5rem_6rem_8rem_5rem_auto] gap-2 text-[12px] font-medium text-text-secondary">
          <span>{t('accounting:invoices.item')}</span>
          <span>{t('accounting:invoices.unit')}</span>
          <span>{t('accounting:invoices.quantity')}</span>
          <span>{t('accounting:invoices.unitPrice')}</span>
          <span>{t('accounting:invoices.vatRate')}</span>
          <span />
        </div>
        {form.lines.map((line, i) => (
          <div key={i} className="grid grid-cols-[2fr_5rem_6rem_8rem_5rem_auto] gap-2">
            <Input value={line.description} onChange={(e) => updateLine(i, { description: e.target.value })} aria-label={t('accounting:invoices.item')} />
            <Input value={line.unit ?? ''} onChange={(e) => updateLine(i, { unit: e.target.value })} aria-label={t('accounting:invoices.unit')} />
            <Input type="number" min={0} value={line.quantity} onChange={(e) => updateLine(i, { quantity: Number(e.target.value) })} aria-label={t('accounting:invoices.quantity')} />
            <Input type="number" min={0} value={line.unitPrice} onChange={(e) => updateLine(i, { unitPrice: Number(e.target.value) })} aria-label={t('accounting:invoices.unitPrice')} />
            <Select value={line.vatRate} onChange={(e) => updateLine(i, { vatRate: Number(e.target.value) })} aria-label={t('accounting:invoices.vatRate')}>
              {[0, 5, 8, 10].map((r) => <option key={r} value={r}>{r}%</option>)}
            </Select>
            <Button variant="ghost" size="sm" disabled={form.lines.length === 1} onClick={() => set({ lines: form.lines.filter((_, idx) => idx !== i) })}>✕</Button>
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => set({ lines: [...form.lines, emptyLine(settings?.defaultVatRate ?? 10)] })}>{t('accounting:invoices.addLine')}</Button>
        <FormField label={t('accounting:invoices.note')} htmlFor="i-note">
          <Textarea id="i-note" rows={2} value={form.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
        </FormField>
        <div className="space-y-1 text-right">
          <div>{t('accounting:invoices.subtotal')}: <span className="font-mono">{money(subtotal)}</span></div>
          <div>{t('accounting:invoices.vat')}: <span className="font-mono">{money(vat)}</span></div>
          <div className="text-[14px] font-semibold">{t('accounting:invoices.total')}: <span className="font-mono">{money(subtotal + vat)}</span></div>
        </div>
      </div>
    </Modal>
  );
}

function InvoiceDetail({ invoice, onClose, onEdit }: { invoice: Invoice; onClose: () => void; onEdit: (invoice: Invoice) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const canManage = usePermissions().includes(PERMISSIONS.ACCOUNTING_MANAGE);
  const settings = useAccountingSettings().data;
  const printRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'view' | 'cancel' | 'pay'>('view');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<'cash' | 'bank'>('bank');
  const outstanding = Math.max(0, invoice.total - invoice.paidAmount);
  const issue = useAccountingAction(() => accountingApi.issueInvoice(invoice.id), 'accounting:invoices.issued');
  const remove = useAccountingAction(() => accountingApi.deleteInvoice(invoice.id), 'accounting:invoices.removed');
  const cancel = useAccountingAction(() => accountingApi.cancelInvoice(invoice.id, reason), 'accounting:invoices.cancelled');
  const pay = useAccountingAction(() => {
    const map = settings?.accountMapping;
    return accountingApi.createVoucher({
      type: method === 'cash' ? 'RECEIPT' : 'BANK_IN',
      date: getTodayGmt7DateString(),
      description: t('accounting:invoices.payDescription', { number: invoice.displayNumber, buyer: invoice.buyerName }),
      partnerId: invoice.partnerId,
      invoiceId: invoice.id,
      lines: [{ debitAccount: method === 'cash' ? (map?.cash ?? '1111') : (map?.bank ?? '1121'), creditAccount: map?.receivable ?? '131', amount: outstanding }],
      post: true,
    });
  }, 'accounting:invoices.paidRecorded');
  const pending = issue.isPending || remove.isPending || cancel.isPending || pay.isPending;
  return (
    <Modal open onClose={onClose} size="xl" preventCloseWhilePending={pending} title={`${t('accounting:invoices.invoice')} ${invoice.displayNumber ?? t('accounting:status.DRAFT')}`}>
      <div className="space-y-4">
        <div ref={printRef} className="space-y-3 bg-white p-6 text-[13px] text-black">
          <div className="flex justify-between gap-4">
            <div>
              <div className="text-[15px] font-semibold">{settings?.companyName || '—'}</div>
              <div>{t('accounting:invoices.taxCode')}: {settings?.taxCode || '—'}</div>
              <div>{settings?.address}</div>
              <div>{settings?.phone}</div>
            </div>
            <div className="text-right">
              <div className="text-[18px] font-bold uppercase">{t('accounting:invoices.printTitle')}</div>
              <div>{t('accounting:invoices.series')}: {invoice.series}</div>
              <div>{t('accounting:invoices.number')}: {invoice.number ? String(invoice.number).padStart(7, '0') : '—'}</div>
              <div>{t('accounting:invoices.date')}: {formatDate(invoice.invoiceDate)}</div>
            </div>
          </div>
          <div className="border-t border-black/20 pt-2">
            <div>{t('accounting:invoices.buyer')}: <strong>{invoice.buyerName}</strong></div>
            <div>{t('accounting:invoices.taxCode')}: {invoice.buyerTaxCode ?? '—'}</div>
            <div>{t('accounting:invoices.address')}: {invoice.buyerAddress ?? '—'}</div>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-y border-black/30">
                <th className="py-1 text-left">#</th>
                <th className="py-1 text-left">{t('accounting:invoices.item')}</th>
                <th className="py-1 text-left">{t('accounting:invoices.unit')}</th>
                <th className="py-1 text-right">{t('accounting:invoices.quantity')}</th>
                <th className="py-1 text-right">{t('accounting:invoices.unitPrice')}</th>
                <th className="py-1 text-right">{t('accounting:invoices.vatRate')}</th>
                <th className="py-1 text-right">{t('accounting:invoices.lineAmount')}</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((l, i) => (
                <tr key={i} className="border-b border-black/10">
                  <td className="py-1">{i + 1}</td>
                  <td className="py-1">{l.description}</td>
                  <td className="py-1">{l.unit}</td>
                  <td className="py-1 text-right">{l.quantity}</td>
                  <td className="py-1 text-right">{money(l.unitPrice)}</td>
                  <td className="py-1 text-right">{l.vatRate}%</td>
                  <td className="py-1 text-right">{money(Math.round(l.quantity * l.unitPrice))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ml-auto w-72 space-y-1">
            <div className="flex justify-between"><span>{t('accounting:invoices.subtotal')}</span><span>{money(invoice.subtotal)}</span></div>
            <div className="flex justify-between"><span>{t('accounting:invoices.vat')}</span><span>{money(invoice.vatAmount)}</span></div>
            <div className="flex justify-between font-semibold"><span>{t('accounting:invoices.total')}</span><span>{money(invoice.total)}</span></div>
          </div>
          {invoice.note && <div>{t('accounting:invoices.note')}: {invoice.note}</div>}
          {settings?.bankInfo && <div>{t('accounting:invoices.bankInfo')}: {settings.bankInfo}</div>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <div className="space-x-1">
            <StatusBadge value={invoice.status} />
            {invoice.paymentStatus && <StatusBadge value={invoice.paymentStatus} />}
            {invoice.status === 'ISSUED' && <span className="text-text-secondary">{t('accounting:invoices.outstanding')}: {money(outstanding)}</span>}
            {invoice.cancelReason && <span className="text-error">{invoice.cancelReason}</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => printRef.current && exportElementToPdf(printRef.current, `${invoice.displayNumber ?? 'hoa-don-nhap'}.pdf`)}>{t('accounting:invoices.pdf')}</Button>
            {canManage && invoice.status === 'DRAFT' && (
              <>
                <Button variant="outline" onClick={() => onEdit(invoice)}>{t('accounting:common.edit')}</Button>
                <Button variant="outline" isLoading={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: onClose })}>{t('accounting:common.delete')}</Button>
                <Button isLoading={issue.isPending} onClick={() => issue.mutate(undefined, { onSuccess: onClose })}>{t('accounting:invoices.issue')}</Button>
              </>
            )}
            {canManage && invoice.status === 'ISSUED' && outstanding > 0 && <Button onClick={() => setMode('pay')}>{t('accounting:invoices.recordPayment')}</Button>}
            {canManage && invoice.status === 'ISSUED' && invoice.paidAmount === 0 && <Button variant="outline" onClick={() => setMode('cancel')}>{t('accounting:invoices.cancel')}</Button>}
          </div>
        </div>
        {mode === 'pay' && (
          <div className="flex flex-wrap items-end justify-end gap-2">
            <FormField label={t('accounting:invoices.payMethod')} htmlFor="i-method">
              <Select id="i-method" value={method} onChange={(e) => setMethod(e.target.value as 'cash' | 'bank')}>
                <option value="bank">{t('accounting:invoices.payBank')}</option>
                <option value="cash">{t('accounting:invoices.payCash')}</option>
              </Select>
            </FormField>
            <Button isLoading={pay.isPending} onClick={() => pay.mutate(undefined, { onSuccess: onClose })}>{t('accounting:invoices.confirmPayment', { amount: money(outstanding) })}</Button>
          </div>
        )}
        {mode === 'cancel' && (
          <div className="flex flex-wrap items-end justify-end gap-2">
            <FormField label={t('accounting:invoices.cancelReason')} htmlFor="i-reason" className="w-80">
              <Input id="i-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            </FormField>
            <Button variant="danger" disabled={!reason.trim()} isLoading={cancel.isPending} onClick={() => cancel.mutate(undefined, { onSuccess: onClose })}>{t('accounting:invoices.cancel')}</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

const BUCKETS = ['current', 'd1_30', 'd31_60', 'd61_90', 'over90'] as const;

function AgingSection() {
  const { t } = useTranslation();
  const money = useMoney();
  const [asOf, setAsOf] = useState(getTodayGmt7DateString());
  const query = useAging(asOf);
  return (
    <Section title={t('accounting:invoices.aging')} action={<div className="w-40"><Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} aria-label={t('accounting:invoices.asOf')} /></div>}>
      <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => query.refetch()}>
        {query.data && (
          <div className="space-y-3 text-[13px]">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {BUCKETS.map((b) => (
                <div key={b} className="rounded-radius-sm bg-bg-subtle px-3 py-2">
                  <div className="text-text-secondary">{t(`accounting:aging.${b}`)}</div>
                  <div className="font-mono text-[15px] font-semibold">{money(query.data.buckets[b])}</div>
                </div>
              ))}
            </div>
            {query.data.rows.length > 0 && (
              <table className="w-full">
                <thead className="text-text-secondary">
                  <tr>
                    <Th>{t('accounting:invoices.number')}</Th>
                    <Th>{t('accounting:invoices.buyer')}</Th>
                    <Th>{t('accounting:invoices.dueDate')}</Th>
                    <Th right>{t('accounting:invoices.outstanding')}</Th>
                    <Th right>{t('accounting:aging.daysOverdue')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.rows.map((r) => (
                    <tr key={r.invoiceId} className="border-t border-border-subtle">
                      <td className="px-2 py-1.5 font-mono">{r.displayNumber}</td>
                      <td className="px-2 py-1.5">{r.buyerName}</td>
                      <td className="px-2 py-1.5">{formatDate(r.dueDate ?? r.invoiceDate)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{money(r.outstanding)}</td>
                      <td className="px-2 py-1.5 text-right">{r.daysOverdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </QueryState>
    </Section>
  );
}
