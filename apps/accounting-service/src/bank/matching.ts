// 10/12/2026: goi y khop dong sao ke voi chung tu da ghi so. Chung tu ung vien: co phat sinh tren tai khoan 112x cua
// ngan hang, dung chieu (tien vao = No 112, tien ra = Co 112), cung so tien, lech ngay toi da MATCH_WINDOW_DAYS, chua
// khop voi dong sao ke khac. Tu dong khop chi khi ca 2 phia deu la ung vien duy nhat cua nhau.

export const MATCH_WINDOW_DAYS = 5;

export interface LineForMatch {
  id: string;
  date: string;
  amount: number;
}

export interface VoucherMovement {
  voucherId: string;
  number: string | null;
  date: string;
  description: string;
  /** No - Co tren tai khoan ngan hang cua chung tu (duong = tien vao). */
  net: number;
}

const daysBetween = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

export function candidatesFor(line: LineForMatch, movements: VoucherMovement[], taken: Set<string>): VoucherMovement[] {
  return movements
    .filter((m) => !taken.has(m.voucherId) && Math.abs(m.net - line.amount) < 0.005 && daysBetween(m.date, line.date) <= MATCH_WINDOW_DAYS)
    .sort((x, y) => daysBetween(x.date, line.date) - daysBetween(y.date, line.date));
}

/** Cap (dong sao ke, chung tu) khop chac chan: moi ben chi co dung 1 ung vien la ben kia. */
export function autoMatches(lines: LineForMatch[], movements: VoucherMovement[], taken: Set<string>): Array<{ lineId: string; voucherId: string }> {
  const byLine = new Map(lines.map((line) => [line.id, candidatesFor(line, movements, taken)]));
  const linesPerVoucher = new Map<string, number>();
  for (const candidates of byLine.values()) {
    for (const c of candidates) linesPerVoucher.set(c.voucherId, (linesPerVoucher.get(c.voucherId) ?? 0) + 1);
  }
  const result: Array<{ lineId: string; voucherId: string }> = [];
  for (const [lineId, candidates] of byLine) {
    if (candidates.length === 1 && linesPerVoucher.get(candidates[0].voucherId) === 1) result.push({ lineId, voucherId: candidates[0].voucherId });
  }
  return result;
}
