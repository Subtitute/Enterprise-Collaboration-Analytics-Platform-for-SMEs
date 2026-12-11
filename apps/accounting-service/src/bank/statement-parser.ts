// 10/12/2026: doc sao ke ngan hang dang CSV. Moi ngan hang xuat mot kieu cot khac nhau nen nhan dien cot theo ten
// (khong dau, khong phan biet hoa thuong): ngay, noi dung, so tien co dau HOAC cap cot ghi no (tien ra)/ghi co (tien
// vao), so tham chieu. Ngay chap nhan dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd; so tien chap nhan 1.000.000 hoac 1,000,000.

export interface StatementLineInput {
  date: string;
  description: string;
  /** Duong = tien vao tai khoan, am = tien ra. */
  amount: number;
  reference: string | null;
}

const strip = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const COLUMN_ALIASES: Record<'date' | 'description' | 'amount' | 'debit' | 'credit' | 'reference', string[]> = {
  date: ['ngay', 'ngay giao dich', 'ngay gd', 'ngay hach toan', 'date', 'transaction date', 'posting date'],
  description: ['noi dung', 'dien giai', 'mo ta', 'noi dung giao dich', 'description', 'details', 'remark'],
  amount: ['so tien', 'amount', 'so tien giao dich'],
  debit: ['ghi no', 'no', 'tien ra', 'so tien ghi no', 'debit', 'withdrawal'],
  credit: ['ghi co', 'co', 'tien vao', 'so tien ghi co', 'credit', 'deposit'],
  reference: ['so tham chieu', 'ma gd', 'ma giao dich', 'so ct', 'so chung tu', 'reference', 'ref', 'transaction id'],
};

/** Tach 1 dong CSV (ho tro dau ngoac kep va dau phan cach , hoac ;). */
export function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

export function parseAmount(raw: string): number | null {
  let s = raw.replace(/\s|VND|đ|₫/gi, '');
  if (!s) return 0;
  const negative = /^\(.*\)$/.test(s) || s.startsWith('-');
  s = s.replace(/[()+-]/g, '');
  // "1.234.567,50" (kieu VN) hoac "1,234,567.50" (kieu quoc te): dau xuat hien sau cung la dau thap phan neu sau no
  // co dung 1-2 chu so; con lai la dau phan nghin.
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const decimalSep = Math.max(lastDot, lastComma);
  let normalized = s;
  if (decimalSep >= 0 && s.length - decimalSep - 1 >= 1 && s.length - decimalSep - 1 <= 2) {
    normalized = s.slice(0, decimalSep).replace(/[.,]/g, '') + '.' + s.slice(decimalSep + 1);
  } else {
    normalized = s.replace(/[.,]/g, '');
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return negative ? -value : value;
}

export function parseDate(raw: string): string | null {
  const s = raw.trim().slice(0, 10);
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw.trim().split(/\s+/)[0]);
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
}

export function parseStatementCsv(text: string): { error: string } | { lines: StatementLineInput[] } {
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((r) => r.trim() !== '');
  if (rows.length < 2) return { error: 'Tệp sao kê trống hoặc thiếu dòng tiêu đề' };
  const delimiter = (rows[0].match(/;/g)?.length ?? 0) > (rows[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const header = splitCsvLine(rows[0], delimiter).map(strip);
  const find = (key: keyof typeof COLUMN_ALIASES) => header.findIndex((h) => COLUMN_ALIASES[key].includes(h));
  const cols = { date: find('date'), description: find('description'), amount: find('amount'), debit: find('debit'), credit: find('credit'), reference: find('reference') };
  if (cols.date < 0) return { error: 'Không tìm thấy cột ngày giao dịch' };
  if (cols.amount < 0 && (cols.debit < 0 || cols.credit < 0)) return { error: 'Cần cột "Số tiền" hoặc cặp cột "Ghi nợ"/"Ghi có"' };
  const lines: StatementLineInput[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const cells = splitCsvLine(rows[i], delimiter);
    const date = parseDate(cells[cols.date] ?? '');
    if (!date) return { error: `Dòng ${i + 1}: ngày không hợp lệ` };
    let amount: number | null;
    if (cols.amount >= 0) amount = parseAmount(cells[cols.amount] ?? '');
    else {
      const out = parseAmount(cells[cols.debit] ?? '');
      const inn = parseAmount(cells[cols.credit] ?? '');
      amount = out === null || inn === null ? null : Math.abs(inn) - Math.abs(out);
    }
    if (amount === null) return { error: `Dòng ${i + 1}: số tiền không hợp lệ` };
    if (amount === 0) continue;
    lines.push({
      date,
      description: (cols.description >= 0 ? cells[cols.description] : '')?.slice(0, 500) || '',
      amount: Math.round(amount * 100) / 100,
      reference: (cols.reference >= 0 ? cells[cols.reference] : '')?.slice(0, 100) || null,
    });
  }
  if (lines.length === 0) return { error: 'Tệp sao kê không có giao dịch nào' };
  return { lines };
}
