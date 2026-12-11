import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import type { ComponentKind, Payslip } from './api';

/** 10/12/2026: thanh phan dung chung cua 3 trang Luong & Hop dong. */

export function formatMoney(value: number | null | undefined, language: string): string {
  return new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : language, { maximumFractionDigits: 0 }).format(Math.round(value ?? 0));
}

export function useMoney() {
  const { i18n } = useTranslation();
  return (value: number | null | undefined) => formatMoney(value, i18n.language);
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-[28px] leading-[36px] font-semibold tracking-tight text-text-primary">{title}</h1>
        <p className="mt-1 text-[14px] leading-[22px] text-text-secondary">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

const SECTIONS = [
  { to: '/payroll', key: 'payroll:nav.payslips', end: true },
  { to: '/payroll/contracts', key: 'payroll:nav.contracts', end: false },
  { to: '/payroll/offboarding', key: 'payroll:nav.offboarding', end: false },
];

export function PeopleOpsNav() {
  const { t } = useTranslation();
  return (
    <nav className="flex gap-1 border-b border-border-subtle" aria-label={t('payroll:nav.aria')}>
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

export function StatusBadge({ ns, value }: { ns: string; value: string }) {
  const { t } = useTranslation();
  const variant: Record<string, BadgeVariant> = {
    DRAFT: 'warning',
    LOCKED: 'success',
    ACTIVE: 'success',
    UPCOMING: 'info',
    EXPIRED: 'warning',
    TERMINATED: 'outline',
    PENDING: 'warning',
    HANDOVER: 'info',
    SETTLING: 'info',
    COMPLETED: 'success',
    REJECTED: 'danger',
    CANCELLED: 'outline',
  };
  return <Badge variant={variant[value] ?? 'default'}>{t(`payroll:${ns}.${value}`)}</Badge>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-radius-md border border-border-subtle bg-white p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-text-primary">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const KIND_ORDER: ComponentKind[] = ['EARNING', 'DEDUCTION', 'EMPLOYER', 'INFO'];

/** Phieu luong: tung dong theo nhom, tong thu nhap/khau tru/thuc linh, ngay cong lay tu bien dau vao. */
export function PayslipView({ payslip }: { payslip: Payslip }) {
  const { t } = useTranslation();
  const money = useMoney();
  const v = payslip.variables;
  return (
    <div className="space-y-4 text-[13px]">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['payroll:payslip.workDays', `${v.NGAY_CONG ?? 0}/${v.CONG_CHUAN ?? 0}`],
          ['payroll:payslip.gross', money(payslip.gross)],
          ['payroll:payslip.deductions', money(payslip.deductions)],
          ['payroll:payslip.net', money(payslip.net)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-radius-sm bg-bg-subtle px-3 py-2">
            <div className="text-text-secondary">{t(label)}</div>
            <div className="font-mono text-[15px] font-semibold text-text-primary">{value}</div>
          </div>
        ))}
      </div>
      {KIND_ORDER.map((kind) => {
        const lines = payslip.lines.filter((line) => line.kind === kind);
        if (!lines.length) return null;
        return (
          <div key={kind}>
            <h3 className="mb-1 font-semibold text-text-primary">{t(`payroll:kind.${kind}`)}</h3>
            <table className="w-full">
              <tbody>
                {lines.map((line) => (
                  <tr key={line.code} className="border-b border-border-subtle last:border-0">
                    <td className="py-1.5 text-text-secondary">
                      {line.name}
                      {kind === 'EARNING' && !line.taxable && <span className="ml-1 text-[11px] text-text-tertiary">({t('payroll:payslip.taxFree')})</span>}
                    </td>
                    <td className="py-1.5 text-right font-mono">{money(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
      <div className="flex justify-between rounded-radius-sm bg-bg-subtle px-3 py-2">
        <span className="text-text-secondary">{t('payroll:payslip.employerCost')}</span>
        <span className="font-mono font-semibold">{money(payslip.employerCost)}</span>
      </div>
    </div>
  );
}
