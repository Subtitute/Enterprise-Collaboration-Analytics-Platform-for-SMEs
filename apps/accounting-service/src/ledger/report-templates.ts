import { BalanceFact, roundMoney } from './ledger-rules';

// 10/12/2026: mau bao cao tai chinh dang du lieu - moi chi tieu khai bao cach lay so tu so cai (theo tien to tai
// khoan), nen khi Bo Tai chinh ban hanh mau moi (thong tu thay the TT133 dang du thao) chi can sua bang nay.
//
// Cach lay so:
//  BAL       so du No - Co (net) tai ngay bao cao; dau (-) la lay so du Co
//  DR_DETAIL tong so du No theo tung (tai khoan chi tiet, doi tuong) - vd phai thu khach hang (131 du No)
//  CR_DETAIL tong so du Co theo tung (tai khoan chi tiet, doi tuong) - vd nguoi mua tra truoc (131 du Co)
//  DR_MOV / CR_MOV  phat sinh No / Co trong ky (khong tinh but toan ket chuyen)
//  NET_DR    phat sinh No - phat sinh Co trong ky (chi phi); NET_CR nguoc lai (doanh thu, thu nhap)

export type TermKind = 'BAL' | 'DR_DETAIL' | 'CR_DETAIL' | 'DR_MOV' | 'CR_MOV' | 'NET_DR' | 'NET_CR';

export interface Term {
  sign: 1 | -1;
  kind: TermKind;
  prefixes: string[];
}

export interface ReportLine {
  code: string;
  label: string;
  terms?: Term[];
  /** Chi tieu tong: cong cac ma chi tieu khac; ma bat dau bang '-' la tru. */
  sum?: string[];
  bold?: boolean;
}

export interface ReportTemplate {
  key: string;
  title: string;
  form: string;
  lines: ReportLine[];
}

const t = (kind: TermKind, prefixes: string[], sign: 1 | -1 = 1): Term => ({ kind, prefixes, sign });

/** Bao cao tinh hinh tai chinh, mau B01a-DNN (TT133). Chi tieu 417 gom ca lai/lo chua ket chuyen cua ky. */
export const BALANCE_SHEET: ReportTemplate = {
  key: 'balance-sheet',
  title: 'Báo cáo tình hình tài chính',
  form: 'B01a-DNN',
  lines: [
    { code: '110', label: 'I. Tiền và các khoản tương đương tiền', terms: [t('BAL', ['111', '112'])] },
    { code: '120', label: 'II. Đầu tư tài chính', terms: [t('BAL', ['121', '128', '228', '2291', '2292'])] },
    { code: '130', label: 'III. Các khoản phải thu', sum: ['131', '132', '133', '134', '135', '136'], bold: true },
    { code: '131', label: '1. Phải thu của khách hàng', terms: [t('DR_DETAIL', ['131'])] },
    { code: '132', label: '2. Trả trước cho người bán', terms: [t('DR_DETAIL', ['331'])] },
    { code: '133', label: '3. Vốn kinh doanh ở đơn vị trực thuộc', terms: [t('BAL', ['1361'])] },
    { code: '134', label: '4. Phải thu khác', terms: [t('BAL', ['1368', '1386', '1388', '141']), t('DR_DETAIL', ['334', '338', '3368'])] },
    { code: '135', label: '5. Tài sản thiếu chờ xử lý', terms: [t('BAL', ['1381'])] },
    { code: '136', label: '6. Dự phòng phải thu khó đòi', terms: [t('BAL', ['2293'])] },
    { code: '140', label: 'IV. Hàng tồn kho', sum: ['141', '142'], bold: true },
    { code: '141', label: '1. Hàng tồn kho', terms: [t('BAL', ['151', '152', '153', '154', '155', '156', '157'])] },
    { code: '142', label: '2. Dự phòng giảm giá hàng tồn kho', terms: [t('BAL', ['2294'])] },
    { code: '150', label: 'V. Tài sản cố định', sum: ['151', '152'], bold: true },
    { code: '151', label: '- Nguyên giá', terms: [t('BAL', ['211'])] },
    { code: '152', label: '- Giá trị hao mòn lũy kế', terms: [t('BAL', ['2141', '2142', '2143'])] },
    { code: '160', label: 'VI. Bất động sản đầu tư', sum: ['161', '162'], bold: true },
    { code: '161', label: '- Nguyên giá', terms: [t('BAL', ['217'])] },
    { code: '162', label: '- Giá trị hao mòn lũy kế', terms: [t('BAL', ['2147'])] },
    { code: '170', label: 'VII. Xây dựng cơ bản dở dang', terms: [t('BAL', ['241'])] },
    { code: '180', label: 'VIII. Tài sản khác', sum: ['181', '182'], bold: true },
    { code: '181', label: '1. Thuế GTGT được khấu trừ', terms: [t('BAL', ['133'])] },
    { code: '182', label: '2. Tài sản khác', terms: [t('BAL', ['242']), t('DR_DETAIL', ['333'])] },
    { code: '200', label: 'TỔNG CỘNG TÀI SẢN', sum: ['110', '120', '130', '140', '150', '160', '170', '180'], bold: true },
    { code: '300', label: 'I. Nợ phải trả', sum: ['311', '312', '313', '314', '315', '316', '317', '318', '319', '320'], bold: true },
    { code: '311', label: '1. Phải trả người bán', terms: [t('CR_DETAIL', ['331'])] },
    { code: '312', label: '2. Người mua trả tiền trước', terms: [t('CR_DETAIL', ['131'])] },
    { code: '313', label: '3. Thuế và các khoản phải nộp Nhà nước', terms: [t('CR_DETAIL', ['333'])] },
    { code: '314', label: '4. Phải trả người lao động', terms: [t('CR_DETAIL', ['334'])] },
    { code: '315', label: '5. Phải trả khác', terms: [t('BAL', ['335'], -1), t('CR_DETAIL', ['338', '3368'])] },
    { code: '316', label: '6. Vay và nợ thuê tài chính', terms: [t('BAL', ['341'], -1)] },
    { code: '317', label: '7. Phải trả nội bộ về vốn kinh doanh', terms: [t('BAL', ['3361'], -1)] },
    { code: '318', label: '8. Dự phòng phải trả', terms: [t('BAL', ['352'], -1)] },
    { code: '319', label: '9. Quỹ khen thưởng, phúc lợi', terms: [t('BAL', ['353'], -1)] },
    { code: '320', label: '10. Quỹ phát triển khoa học và công nghệ', terms: [t('BAL', ['356'], -1)] },
    { code: '400', label: 'II. Vốn chủ sở hữu', sum: ['411', '412', '413', '414', '415', '416', '417'], bold: true },
    { code: '411', label: '1. Vốn góp của chủ sở hữu', terms: [t('BAL', ['4111'], -1)] },
    { code: '412', label: '2. Thặng dư vốn cổ phần', terms: [t('BAL', ['4112'], -1)] },
    { code: '413', label: '3. Vốn khác của chủ sở hữu', terms: [t('BAL', ['4118'], -1)] },
    { code: '414', label: '4. Cổ phiếu quỹ', terms: [t('BAL', ['419'], -1)] },
    { code: '415', label: '5. Chênh lệch tỷ giá hối đoái', terms: [t('BAL', ['413'], -1)] },
    { code: '416', label: '6. Các quỹ thuộc vốn chủ sở hữu', terms: [t('BAL', ['418'], -1)] },
    { code: '417', label: '7. Lợi nhuận sau thuế chưa phân phối', terms: [t('BAL', ['421', '5', '6', '7', '8', '9'], -1)] },
    { code: '500', label: 'TỔNG CỘNG NGUỒN VỐN', sum: ['300', '400'], bold: true },
  ],
};

/** Bao cao ket qua hoat dong kinh doanh, mau B02-DNN (TT133). */
export const INCOME_STATEMENT: ReportTemplate = {
  key: 'income-statement',
  title: 'Báo cáo kết quả hoạt động kinh doanh',
  form: 'B02-DNN',
  lines: [
    { code: '01', label: '1. Doanh thu bán hàng và cung cấp dịch vụ', terms: [t('CR_MOV', ['511'])] },
    { code: '02', label: '2. Các khoản giảm trừ doanh thu', terms: [t('DR_MOV', ['511'])] },
    { code: '10', label: '3. Doanh thu thuần về bán hàng và cung cấp dịch vụ', sum: ['01', '-02'], bold: true },
    { code: '11', label: '4. Giá vốn hàng bán', terms: [t('NET_DR', ['632'])] },
    { code: '20', label: '5. Lợi nhuận gộp về bán hàng và cung cấp dịch vụ', sum: ['10', '-11'], bold: true },
    { code: '21', label: '6. Doanh thu hoạt động tài chính', terms: [t('NET_CR', ['515'])] },
    { code: '22', label: '7. Chi phí tài chính', terms: [t('NET_DR', ['635'])] },
    { code: '24', label: '8. Chi phí quản lý kinh doanh', terms: [t('NET_DR', ['642'])] },
    { code: '30', label: '9. Lợi nhuận thuần từ hoạt động kinh doanh', sum: ['20', '21', '-22', '-24'], bold: true },
    { code: '31', label: '10. Thu nhập khác', terms: [t('NET_CR', ['711'])] },
    { code: '32', label: '11. Chi phí khác', terms: [t('NET_DR', ['811'])] },
    { code: '40', label: '12. Lợi nhuận khác', sum: ['31', '-32'], bold: true },
    { code: '50', label: '13. Tổng lợi nhuận kế toán trước thuế', sum: ['30', '40'], bold: true },
    { code: '51', label: '14. Chi phí thuế thu nhập doanh nghiệp', terms: [t('NET_DR', ['821'])] },
    { code: '60', label: '15. Lợi nhuận sau thuế thu nhập doanh nghiệp', sum: ['50', '-51'], bold: true },
  ],
};

export interface ReportResult {
  key: string;
  title: string;
  form: string;
  lines: Array<{ code: string; label: string; amount: number; bold: boolean }>;
}

const matches = (code: string, prefixes: string[]) => prefixes.some((p) => code.startsWith(p));

function termValue(term: Term, facts: BalanceFact[]): number {
  let total = 0;
  if (term.kind === 'DR_DETAIL' || term.kind === 'CR_DETAIL') {
    const groups = new Map<string, number>();
    for (const f of facts) {
      if (!matches(f.accountCode, term.prefixes)) continue;
      const key = `${f.accountCode}|${f.partnerId ?? ''}`;
      groups.set(key, (groups.get(key) ?? 0) + f.openingNet + f.debit - f.credit);
    }
    for (const net of groups.values()) {
      const value = roundMoney(net);
      if (term.kind === 'DR_DETAIL' && value > 0) total += value;
      if (term.kind === 'CR_DETAIL' && value < 0) total -= value;
    }
  } else {
    for (const f of facts) {
      if (!matches(f.accountCode, term.prefixes)) continue;
      if (term.kind === 'BAL') total += f.openingNet + f.debit - f.credit;
      else if (term.kind === 'DR_MOV') total += f.debit;
      else if (term.kind === 'CR_MOV') total += f.credit;
      else if (term.kind === 'NET_DR') total += f.debit - f.credit;
      else if (term.kind === 'NET_CR') total += f.credit - f.debit;
    }
  }
  return term.sign * total;
}

/**
 * Tinh 1 mau bao cao tu so lieu tong hop. Bang can doi dung `facts` voi openingNet = so du truoc ky + phat sinh
 * (tuc so du tai ngay bao cao); bao cao ket qua dung debit/credit la phat sinh trong ky (da loai ket chuyen).
 */
export function evaluateReport(template: ReportTemplate, facts: BalanceFact[]): ReportResult {
  const values = new Map<string, number>();
  const resolve = (code: string, stack: string[] = []): number => {
    if (values.has(code)) return values.get(code)!;
    const line = template.lines.find((l) => l.code === code);
    if (!line || stack.includes(code)) return 0;
    let amount = 0;
    if (line.terms) amount = line.terms.reduce((sum, term) => sum + termValue(term, facts), 0);
    if (line.sum) {
      for (const ref of line.sum) {
        const negative = ref.startsWith('-');
        const value = resolve(negative ? ref.slice(1) : ref, [...stack, code]);
        amount += negative ? -value : value;
      }
    }
    amount = roundMoney(amount);
    values.set(code, amount);
    return amount;
  };
  return {
    key: template.key,
    title: template.title,
    form: template.form,
    lines: template.lines.map((line) => ({ code: line.code, label: line.label, amount: resolve(line.code), bold: !!line.bold })),
  };
}
