import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Input, Select } from '@/components/ui/Input';
import { cn, getTodayGmt7DateString } from '@/lib/utils';
import type { Account, Partner } from './api';

/** 10/12/2026: thanh phan dung chung cua cac trang Ke toan. */

const SECTIONS = [
  { to: '/accounting', key: 'accounting:nav.vouchers', end: true },
  { to: '/accounting/invoices', key: 'accounting:nav.invoices', end: false },
  { to: '/accounting/bank', key: 'accounting:nav.bank', end: false },
  { to: '/accounting/books', key: 'accounting:nav.books', end: false },
  { to: '/accounting/periods', key: 'accounting:nav.periods', end: false },
  { to: '/accounting/catalog', key: 'accounting:nav.catalog', end: false },
];

export function AccountingNav() {
  const { t } = useTranslation();
  return (
    <nav className="flex flex-wrap gap-1 border-b border-border-subtle" aria-label={t('accounting:nav.aria')}>
      {SECTIONS.map((section) => (
        <NavLink
          key={section.to}
          to={section.to}
          end={section.end}
          className={({ isActive }) =>
            cn(
              '-mb-px border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
              isActive ? 'border-text-primary text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary',
            )
          }
        >
          {t(section.key)}
        </NavLink>
      ))}
    </nav>
  );
}

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  DRAFT: 'warning',
  POSTED: 'success',
  ISSUED: 'success',
  VOID: 'outline',
  CANCELLED: 'outline',
  DISMISSED: 'outline',
  OPEN: 'info',
  CLOSED: 'success',
  UNMATCHED: 'warning',
  MATCHED: 'success',
  IGNORED: 'outline',
  UNPAID: 'danger',
  PARTIAL: 'warning',
  PAID: 'success',
};

export function StatusBadge({ value }: { value: string }) {
  const { t } = useTranslation();
  return <Badge variant={STATUS_VARIANT[value] ?? 'default'}>{t(`accounting:status.${value}`)}</Badge>;
}

/** Chon tai khoan chi tiet (hach toan duoc). */
export function AccountSelect({ accounts, value, onChange, id, prefix, ariaLabel }: { accounts: Account[]; value: string; onChange: (code: string) => void; id?: string; prefix?: string; ariaLabel?: string }) {
  const { t } = useTranslation();
  const options = accounts.filter((a) => a.postable && (!prefix || a.code.startsWith(prefix)));
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}>
      <option value="">{t('accounting:common.chooseAccount')}</option>
      {options.map((a) => (
        <option key={a.code} value={a.code}>
          {a.code} - {a.name}
        </option>
      ))}
    </Select>
  );
}

export function PartnerSelect({ partners, value, onChange, id, ariaLabel }: { partners: Partner[]; value: string; onChange: (id: string) => void; id?: string; ariaLabel?: string }) {
  const { t } = useTranslation();
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}>
      <option value="">{t('accounting:common.choosePartner')}</option>
      {partners
        .filter((p) => p.isActive || p.id === value)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {p.code} - {p.name}
          </option>
        ))}
    </Select>
  );
}

export function monthStart(date = getTodayGmt7DateString()): string {
  return `${date.slice(0, 7)}-01`;
}

export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (range: { from: string; to: string }) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-40"><Input type="date" aria-label={t('accounting:common.from')} value={from} onChange={(e) => onChange({ from: e.target.value, to })} /></div>
      <span className="text-text-tertiary">→</span>
      <div className="w-40"><Input type="date" aria-label={t('accounting:common.to')} value={to} onChange={(e) => onChange({ from, to: e.target.value })} /></div>
    </div>
  );
}

/** Bang don gian: tieu de cot + noi dung, can phai cho cot so. */
export function Th({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return <th className={cn('px-2 py-2 font-medium', right ? 'text-right' : 'text-left')}>{children}</th>;
}
