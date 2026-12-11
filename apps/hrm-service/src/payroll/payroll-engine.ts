import { SalaryComponentKind } from '../entities/salary-component.entity';
import { PayslipLine } from '../entities/payslip.entity';
import { FormulaError, FormulaNode, collectVariables, evaluateFormula, parseFormula, roundHalfAwayFromZero } from './formula';

/**
 * 10/12/2026: phan thuan cua tinh luong - khong cham DB de test du truong hop bien.
 * Thu tu tinh theo PHU THUOC giua cac cong thuc (nhu Excel), khong theo thu tu hien thi; vong lap bi bao loi.
 */

export interface ComponentDef {
  code: string;
  name: string;
  kind: SalaryComponentKind;
  formula: string;
  taxable: boolean;
}

/** Bien tong hop do engine tinh tu cac thanh phan EARNING. */
export const AGGREGATE_GROSS = 'TONG_THU_NHAP';
export const AGGREGATE_TAXABLE = 'THU_NHAP_CHIU_THUE';
const AGGREGATES = [AGGREGATE_GROSS, AGGREGATE_TAXABLE];

/** Bien phu cap lay tu hop dong: ma PC_*, nhan vien khong co phu cap do thi bang 0. */
export const ALLOWANCE_PREFIX = 'PC_';

export interface TaxBracket {
  upTo: number | null;
  rate: number;
}

export function progressiveTax(income: number, brackets: TaxBracket[]): number {
  let tax = 0;
  let lower = 0;
  for (const bracket of brackets) {
    if (income <= lower) break;
    const upper = bracket.upTo ?? Infinity;
    tax += (Math.min(income, upper) - lower) * bracket.rate;
    lower = upper;
  }
  return tax;
}

/** Bieu thue tu tham so: THUE_SO_BAC, THUE_BAC_i_DEN (tru bac cuoi), THUE_BAC_i_TY_LE. */
export function buildTaxBrackets(params: Record<string, number>): TaxBracket[] {
  const count = Math.trunc(params.THUE_SO_BAC ?? 0);
  const brackets: TaxBracket[] = [];
  let previous = 0;
  for (let i = 1; i <= count; i++) {
    const rate = params[`THUE_BAC_${i}_TY_LE`];
    if (rate === undefined) throw new FormulaError(`Thiếu tham số THUE_BAC_${i}_TY_LE`);
    const upTo = i < count ? params[`THUE_BAC_${i}_DEN`] : null;
    if (upTo === undefined) throw new FormulaError(`Thiếu tham số THUE_BAC_${i}_DEN`);
    if (upTo !== null && upTo <= previous) throw new FormulaError(`Ngưỡng bậc thuế ${i} phải lớn hơn bậc trước`);
    brackets.push({ upTo, rate });
    previous = upTo ?? previous;
  }
  return brackets;
}

export interface ParameterRow {
  code: string;
  effectiveFrom: string;
  value: number;
}

/** Gia tri tung tham so tai ngay `date` = dong co ngay hieu luc lon nhat <= date. */
export function resolveParameters(rows: ParameterRow[], date: string): Record<string, number> {
  const chosen = new Map<string, ParameterRow>();
  for (const row of rows) {
    if (row.effectiveFrom > date) continue;
    const current = chosen.get(row.code);
    if (!current || row.effectiveFrom > current.effectiveFrom) chosen.set(row.code, row);
  }
  const params: Record<string, number> = {};
  chosen.forEach((row, code) => (params[code] = Number(row.value)));
  // Luong toi thieu vung cua doanh nghiep = muc cua vung dang ap dung.
  const region = Math.trunc(params.VUNG_DOANH_NGHIEP ?? 1);
  const regional = params[`LTTV_VUNG_${region}`];
  if (regional !== undefined) params.LUONG_TOI_THIEU_VUNG = regional;
  return params;
}

export interface PayslipComputation {
  lines: PayslipLine[];
  gross: number;
  taxableIncome: number;
  deductions: number;
  net: number;
  employerCost: number;
}

function tagged(code: string, err: unknown): unknown {
  if (err instanceof FormulaError && !err.message.startsWith('[')) return new FormulaError(`[${code}] ${err.message}`);
  return err;
}

export function computePayslip(components: ComponentDef[], variables: Record<string, number>, brackets: TaxBracket[]): PayslipComputation {
  const byCode = new Map(components.map((component) => [component.code, component]));
  const trees = new Map<string, FormulaNode>();
  for (const component of components) {
    try {
      trees.set(component.code, parseFormula(component.formula));
    } catch (err) {
      throw tagged(component.code, err);
    }
  }
  const earnings = components.filter((component) => component.kind === SalaryComponentKind.EARNING);
  const values = new Map<string, number>();
  const visiting: string[] = [];

  const resolve = (name: string): number => {
    const cached = values.get(name);
    if (cached !== undefined) return cached;
    if (visiting.includes(name)) {
      throw new FormulaError(`Vòng lặp công thức: ${[...visiting.slice(visiting.indexOf(name)), name].join(' → ')}`);
    }
    visiting.push(name);
    let value: number;
    try {
      const component = byCode.get(name);
      if (component) {
        let raw: number;
        try {
          raw = evaluateFormula(trees.get(name) as FormulaNode, { resolve, progressiveTax: (income) => progressiveTax(income, brackets) });
        } catch (err) {
          throw tagged(name, err);
        }
        if (!Number.isFinite(raw)) throw new FormulaError(`[${name}] Kết quả không phải số hữu hạn`);
        // Tien VND khong co so le; gia tri trung gian (INFO) giu nguyen do chinh xac.
        value = component.kind === SalaryComponentKind.INFO ? raw : roundHalfAwayFromZero(raw);
      } else if (name === AGGREGATE_GROSS) {
        value = earnings.reduce((sum, component) => sum + resolve(component.code), 0);
      } else if (name === AGGREGATE_TAXABLE) {
        value = earnings.filter((component) => component.taxable).reduce((sum, component) => sum + resolve(component.code), 0);
      } else if (name in variables) {
        value = Number(variables[name]);
      } else if (name.startsWith(ALLOWANCE_PREFIX)) {
        value = 0;
      } else {
        throw new FormulaError(`Biến không xác định: ${name}`);
      }
    } finally {
      visiting.pop();
    }
    values.set(name, value);
    return value;
  };

  const lines: PayslipLine[] = components.map((component) => ({
    code: component.code,
    name: component.name,
    kind: component.kind,
    amount: resolve(component.code),
    taxable: component.kind === SalaryComponentKind.EARNING && component.taxable,
  }));
  const sumOf = (kind: SalaryComponentKind) => lines.filter((line) => line.kind === kind).reduce((sum, line) => sum + line.amount, 0);
  const gross = sumOf(SalaryComponentKind.EARNING);
  const deductions = sumOf(SalaryComponentKind.DEDUCTION);
  return {
    lines,
    gross,
    taxableIncome: resolve(AGGREGATE_TAXABLE),
    deductions,
    net: gross - deductions,
    employerCost: gross + sumOf(SalaryComponentKind.EMPLOYER),
  };
}

/**
 * Kiem tra bo thanh phan truoc khi luu: ma khong trung bien, cong thuc dung cu phap, moi bien deu biet,
 * khong co vong lap. `knownNames` = bien he thong + ma tham so. Tra ve thong bao loi hoac null.
 */
export function findComponentsError(components: ComponentDef[], knownNames: Set<string>): string | null {
  const codes = new Set<string>();
  for (const component of components) {
    if (codes.has(component.code)) return `Mã thành phần ${component.code} bị trùng`;
    if (knownNames.has(component.code) || AGGREGATES.includes(component.code) || component.code.startsWith(ALLOWANCE_PREFIX)) {
      return `Mã ${component.code} trùng với tên biến hệ thống, tham số hoặc tiền tố phụ cấp PC_`;
    }
    codes.add(component.code);
  }
  const deps = new Map<string, string[]>();
  for (const component of components) {
    let used: Set<string>;
    try {
      used = collectVariables(parseFormula(component.formula));
    } catch (err) {
      return `[${component.code}] ${(err as Error).message}`;
    }
    for (const name of used) {
      if (!codes.has(name) && !knownNames.has(name) && !AGGREGATES.includes(name) && !name.startsWith(ALLOWANCE_PREFIX)) {
        return `[${component.code}] Biến không xác định: ${name}`;
      }
    }
    deps.set(component.code, [...used].filter((name) => codes.has(name) || AGGREGATES.includes(name)));
  }
  const earnings = components.filter((component) => component.kind === SalaryComponentKind.EARNING);
  deps.set(AGGREGATE_GROSS, earnings.map((component) => component.code));
  deps.set(AGGREGATE_TAXABLE, earnings.filter((component) => component.taxable).map((component) => component.code));

  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (node: string, path: string[]): string | null => {
    if (state.get(node) === 'done') return null;
    if (state.get(node) === 'visiting') return `Vòng lặp công thức: ${[...path.slice(path.indexOf(node)), node].join(' → ')}`;
    state.set(node, 'visiting');
    for (const next of deps.get(node) ?? []) {
      const error = visit(next, [...path, node]);
      if (error) return error;
    }
    state.set(node, 'done');
    return null;
  };
  for (const node of deps.keys()) {
    const error = visit(node, []);
    if (error) return error;
  }
  return null;
}
