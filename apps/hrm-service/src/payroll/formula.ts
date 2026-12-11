/**
 * 10/12/2026: bo dich cong thuc luong kieu Excel - tu phan tich cu phap, KHONG dung eval/new Function
 * (cong thuc do ke toan nhap, coi nhu du lieu khong tin cay).
 *
 * Cu phap: so (12, 1.5, 8%), bien VIET_HOA, + - * / ( ), so sanh < <= > >= = <> (tra 1/0),
 * ham IF(dk; a; b), MIN, MAX, ROUND(x[, so_le]), ABS, THUE_LUY_TIEN(x). Dau phan cach tham so la ',' hoac ';'.
 */

export class FormulaError extends Error {}

type BinaryOp = '+' | '-' | '*' | '/' | '<' | '<=' | '>' | '>=' | '=' | '<>';

export type FormulaNode =
  | { k: 'num'; v: number }
  | { k: 'var'; name: string }
  | { k: 'neg'; arg: FormulaNode }
  | { k: 'bin'; op: BinaryOp; left: FormulaNode; right: FormulaNode }
  | { k: 'call'; fn: string; args: FormulaNode[] };

/** Ten ham -> [so tham so toi thieu, toi da]. */
const FUNCTIONS: Record<string, [number, number]> = {
  IF: [3, 3],
  MIN: [1, 50],
  MAX: [1, 50],
  ROUND: [1, 2],
  ABS: [1, 1],
  THUE_LUY_TIEN: [1, 1],
};

const MAX_LENGTH = 1000;
const MAX_DEPTH = 40;

type Token = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const num = /^\d+(\.\d+)?%?/.exec(source.slice(i));
    if (num) {
      const raw = num[0];
      const value = Number(raw.replace('%', ''));
      tokens.push({ t: 'num', v: raw.endsWith('%') ? value / 100 : value });
      i += raw.length;
      continue;
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i));
    if (id) {
      tokens.push({ t: 'id', v: id[0].toUpperCase() });
      i += id[0].length;
      continue;
    }
    const two = source.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>') {
      tokens.push({ t: 'op', v: two });
      i += 2;
      continue;
    }
    if ('+-*/(),;<>='.includes(ch)) {
      tokens.push({ t: 'op', v: ch === ';' ? ',' : ch });
      i++;
      continue;
    }
    throw new FormulaError(`Ký tự không hợp lệ "${ch}" ở vị trí ${i + 1}`);
  }
  return tokens;
}

/** Phan tich 1 cong thuc thanh cay; nem FormulaError kem thong bao tieng Viet neu sai cu phap. */
export function parseFormula(source: string): FormulaNode {
  if (typeof source !== 'string' || !source.trim()) throw new FormulaError('Công thức không được để trống');
  if (source.length > MAX_LENGTH) throw new FormulaError(`Công thức dài quá ${MAX_LENGTH} ký tự`);
  const tokens = tokenize(source);
  let pos = 0;
  let depth = 0;

  const peek = (): Token | undefined => tokens[pos];
  const isOp = (value: string): boolean => peek()?.t === 'op' && peek()?.v === value;
  const expect = (value: string): void => {
    if (!isOp(value)) throw new FormulaError(`Thiếu "${value}"`);
    pos++;
  };

  const comparison = (): FormulaNode => {
    const left = additive();
    const token = peek();
    if (token?.t === 'op' && ['<', '<=', '>', '>=', '=', '<>'].includes(token.v)) {
      pos++;
      return { k: 'bin', op: token.v as BinaryOp, left, right: additive() };
    }
    return left;
  };

  const additive = (): FormulaNode => {
    let node = term();
    while (isOp('+') || isOp('-')) {
      const op = (tokens[pos++] as Token).v as BinaryOp;
      node = { k: 'bin', op, left: node, right: term() };
    }
    return node;
  };

  const term = (): FormulaNode => {
    let node = unary();
    while (isOp('*') || isOp('/')) {
      const op = (tokens[pos++] as Token).v as BinaryOp;
      node = { k: 'bin', op, left: node, right: unary() };
    }
    return node;
  };

  const unary = (): FormulaNode => {
    if (isOp('-')) {
      pos++;
      return { k: 'neg', arg: unary() };
    }
    if (isOp('+')) {
      pos++;
      return unary();
    }
    return primary();
  };

  const primary = (): FormulaNode => {
    if (++depth > MAX_DEPTH) throw new FormulaError('Công thức lồng nhau quá sâu');
    try {
      const token = peek();
      if (!token) throw new FormulaError('Công thức kết thúc đột ngột');
      if (token.t === 'num') {
        pos++;
        return { k: 'num', v: token.v };
      }
      if (token.t === 'id') {
        pos++;
        if (!isOp('(')) return { k: 'var', name: token.v };
        const arity = FUNCTIONS[token.v];
        if (!arity) throw new FormulaError(`Hàm không được hỗ trợ: ${token.v}`);
        pos++;
        const args: FormulaNode[] = [];
        if (!isOp(')')) {
          args.push(comparison());
          while (isOp(',')) {
            pos++;
            args.push(comparison());
          }
        }
        expect(')');
        if (args.length < arity[0] || args.length > arity[1]) {
          throw new FormulaError(`Hàm ${token.v} nhận ${arity[0] === arity[1] ? arity[0] : `${arity[0]}-${arity[1]}`} tham số`);
        }
        return { k: 'call', fn: token.v, args };
      }
      if (token.v === '(') {
        pos++;
        const inner = comparison();
        expect(')');
        return inner;
      }
      throw new FormulaError(`Không mong đợi "${token.v}"`);
    } finally {
      depth--;
    }
  };

  const tree = comparison();
  if (pos < tokens.length) throw new FormulaError(`Thừa "${(tokens[pos] as Token).v}" ở cuối công thức`);
  return tree;
}

/** Cac bien (khong tinh ten ham) ma cong thuc tham chieu. */
export function collectVariables(node: FormulaNode, into = new Set<string>()): Set<string> {
  switch (node.k) {
    case 'var':
      into.add(node.name);
      break;
    case 'neg':
      collectVariables(node.arg, into);
      break;
    case 'bin':
      collectVariables(node.left, into);
      collectVariables(node.right, into);
      break;
    case 'call':
      node.args.forEach((arg) => collectVariables(arg, into));
      break;
  }
  return into;
}

/** Lam tron kieu Excel (0.5 lam tron ra xa 0), tranh sai so nhi phan nhu 1.005. */
export function roundHalfAwayFromZero(value: number, digits = 0): number {
  // So le am (ROUND(x; -3)) lam tron den hang nghin - chia/nhan so nguyen de khong lech 0.0000001.
  if (digits < 0) {
    const unit = 10 ** -digits;
    return Math.sign(value) * Math.round(Number((Math.abs(value) / unit).toPrecision(15))) * unit;
  }
  const factor = 10 ** digits;
  const scaled = Math.abs(value) * factor;
  const rounded = Math.round(Number(scaled.toPrecision(15)));
  return (Math.sign(value) * rounded) / factor;
}

export interface FormulaContext {
  resolve: (name: string) => number;
  progressiveTax: (income: number) => number;
}

export function evaluateFormula(node: FormulaNode, ctx: FormulaContext): number {
  switch (node.k) {
    case 'num':
      return node.v;
    case 'var':
      return ctx.resolve(node.name);
    case 'neg':
      return -evaluateFormula(node.arg, ctx);
    case 'bin': {
      const a = evaluateFormula(node.left, ctx);
      const b = evaluateFormula(node.right, ctx);
      switch (node.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          if (b === 0) throw new FormulaError('Chia cho 0');
          return a / b;
        case '<':
          return a < b ? 1 : 0;
        case '<=':
          return a <= b ? 1 : 0;
        case '>':
          return a > b ? 1 : 0;
        case '>=':
          return a >= b ? 1 : 0;
        case '=':
          return a === b ? 1 : 0;
        case '<>':
          return a !== b ? 1 : 0;
      }
      break;
    }
    case 'call': {
      // IF chi tinh nhanh duoc chon - nhanh con lai co the chia cho 0 ma khong sao, giong Excel.
      if (node.fn === 'IF') {
        return evaluateFormula(node.args[0], ctx) !== 0 ? evaluateFormula(node.args[1], ctx) : evaluateFormula(node.args[2], ctx);
      }
      const values = node.args.map((arg) => evaluateFormula(arg, ctx));
      switch (node.fn) {
        case 'MIN':
          return Math.min(...values);
        case 'MAX':
          return Math.max(...values);
        case 'ROUND':
          return roundHalfAwayFromZero(values[0], Math.trunc(values[1] ?? 0));
        case 'ABS':
          return Math.abs(values[0]);
        case 'THUE_LUY_TIEN':
          return ctx.progressiveTax(values[0]);
      }
    }
  }
  throw new FormulaError('Công thức không hợp lệ');
}
