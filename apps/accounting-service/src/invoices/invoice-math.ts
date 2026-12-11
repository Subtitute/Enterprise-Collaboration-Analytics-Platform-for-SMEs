import type { InvoiceLine } from '../entities/invoice.entity';
import { roundMoney } from '../ledger/ledger-rules';

// 10/12/2026: tinh tien hoa don - thanh tien tung dong lam tron toi dong, thue GTGT tinh theo tung nhom thue suat
// (cong thanh tien cung thue suat roi moi nhan thue suat, tranh sai lech do lam tron tung dong).

export interface InvoiceTotals {
  subtotal: number;
  vatAmount: number;
  total: number;
  byRate: Array<{ vatRate: number; amount: number; vat: number }>;
}

export const lineAmount = (line: Pick<InvoiceLine, 'quantity' | 'unitPrice'>): number => Math.round(line.quantity * line.unitPrice);

export function invoiceTotals(lines: InvoiceLine[]): InvoiceTotals {
  const groups = new Map<number, number>();
  for (const line of lines) groups.set(line.vatRate, (groups.get(line.vatRate) ?? 0) + lineAmount(line));
  const byRate = [...groups.entries()]
    .sort(([x], [y]) => x - y)
    .map(([vatRate, amount]) => ({ vatRate, amount, vat: Math.round((amount * vatRate) / 100) }));
  const subtotal = byRate.reduce((s, g) => s + g.amount, 0);
  const vatAmount = byRate.reduce((s, g) => s + g.vat, 0);
  return { subtotal: roundMoney(subtotal), vatAmount: roundMoney(vatAmount), total: roundMoney(subtotal + vatAmount), byRate };
}

/** So hoa don hien thi: ky hieu + so 7 chu so (vd HD-0000012). */
export const formatInvoiceNumber = (series: string, number: number | null): string | null =>
  number === null ? null : `${series}-${String(number).padStart(7, '0')}`;
