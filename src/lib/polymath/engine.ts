import { formatNum } from "./format.ts";

export type Angle = "DEG" | "RAD" | "GRAD";

export type Ast =
  | { kind: "num"; value: number }
  | { kind: "name"; name: string }
  | { kind: "unary"; op: "+" | "-" | "~"; expr: Ast }
  | { kind: "bin"; op: BinOp; left: Ast; right: Ast }
  | { kind: "call"; name: string; args: Ast[] }
  | { kind: "fact"; expr: Ast };

export type BinOp =
  | "+"
  | "-"
  | "*"
  | "/"
  | "%"
  | "^"
  | "&"
  | "|"
  | "xor"
  | "<<"
  | ">>"
  | "<"
  | ">"
  | "<="
  | ">="
  | "=="
  | "!=";

export type Stmt =
  | { kind: "expr"; expr: Ast }
  | { kind: "assign"; name: string; expr: Ast };

export class CalcError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CalcError";
  }
}

export type Scope = {
  angle: Angle;
  ans: number;
  vars: Record<string, number>;
};

const FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "atan2",
  "sinh",
  "cosh",
  "tanh",
  "ln",
  "log",
  "log2",
  "exp",
  "sqrt",
  "cbrt",
  "abs",
  "floor",
  "ceil",
  "round",
  "trunc",
  "sign",
  "min",
  "max",
  "hypot",
  "mod",
  "pow",
  "gcd",
  "lcm",
  "ncr",
  "npr",
  "clamp",
  "deg",
  "rad",
  "mean",
  "rand",
]);

/** Names the bench resolves without an assignment. */
export const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
  c: 299792458,
  G: 6.6743e-11,
  h: 6.62607015e-34,
  hbar: 1.054571817e-34,
  NA: 6.02214076e23,
  kB: 1.380649e-23,
  qe: 1.602176634e-19,
  me: 9.1093837015e-31,
  mp: 1.67262192369e-27,
  eps0: 8.8541878128e-12,
  mu0: 1.25663706212e-6,
  R: 8.314462618,
  sigma: 5.670374419e-8,
  g0: 9.80665,
  atm: 101325,
  inf: Infinity,
};

const RESERVED = new Set([...FUNCTIONS, ...Object.keys(CONSTANTS), "ans", "xor"]);

type Tok =
  | { k: "num"; v: number; pos: number }
  | { k: "id"; v: string; pos: number }
  | { k: "op"; v: string; pos: number }
  | { k: "lp"; pos: number }
  | { k: "rp"; pos: number }
  | { k: "comma"; pos: number }
  | { k: "eof"; pos: number };

const TWO = ["**", "<<", ">>", "<=", ">=", "==", "!="];

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    const pos = i;

    if (c === "(") {
      out.push({ k: "lp", pos });
      i++;
      continue;
    }
    if (c === ")") {
      out.push({ k: "rp", pos });
      i++;
      continue;
    }
    if (c === ",") {
      out.push({ k: "comma", pos });
      i++;
      continue;
    }

    const two = src.slice(i, i + 2);
    if (TWO.includes(two)) {
      out.push({ k: "op", v: two, pos });
      i += 2;
      continue;
    }

    if ("+-*/%^&|~!<>=√×÷−·∙⊕²".includes(c)) {
      const map: Record<string, string> = {
        "×": "*",
        "÷": "/",
        "−": "-",
        "·": "*",
        "∙": "*",
        "⊕": "xor",
        "²": "²",
      };
      out.push({ k: "op", v: map[c] ?? c, pos });
      i++;
      continue;
    }

    if (c === "π" || c === "φ" || c === "τ") {
      const name = c === "π" ? "pi" : c === "φ" ? "phi" : "tau";
      out.push({ k: "id", v: name, pos });
      i++;
      continue;
    }

    if (isDigit(c) || (c === "." && isDigit(src[i + 1] ?? ""))) {
      const start = i;
      if (c === "0" && (src[i + 1] === "x" || src[i + 1] === "X")) {
        i += 2;
        const h0 = i;
        while (i < n && isHex(src[i])) i++;
        if (i === h0) throw new CalcError("Incomplete hex literal");
        out.push({ k: "num", v: Number.parseInt(src.slice(h0, i), 16), pos });
        continue;
      }
      if (c === "0" && (src[i + 1] === "b" || src[i + 1] === "B")) {
        i += 2;
        const h0 = i;
        while (i < n && (src[i] === "0" || src[i] === "1" || src[i] === "_")) i++;
        const digits = src.slice(h0, i).replace(/_/g, "");
        if (!digits) throw new CalcError("Incomplete binary literal");
        out.push({ k: "num", v: Number.parseInt(digits, 2), pos });
        continue;
      }
      if (c === "0" && (src[i + 1] === "o" || src[i + 1] === "O")) {
        i += 2;
        const h0 = i;
        while (i < n && /[0-7_]/.test(src[i])) i++;
        const digits = src.slice(h0, i).replace(/_/g, "");
        if (!digits) throw new CalcError("Incomplete octal literal");
        out.push({ k: "num", v: Number.parseInt(digits, 8), pos });
        continue;
      }

      while (i < n && (isDigit(src[i]) || src[i] === "_")) i++;
      if (src[i] === ".") {
        i++;
        while (i < n && (isDigit(src[i]) || src[i] === "_")) i++;
      }
      if (src[i] === "e" || src[i] === "E") {
        const e = i;
        let j = i + 1;
        if (src[j] === "+" || src[j] === "-") j++;
        if (isDigit(src[j] ?? "")) {
          i = j;
          while (i < n && isDigit(src[i])) i++;
        } else {
          i = e;
        }
      }
      const raw = src.slice(start, i).replace(/_/g, "");
      const v = Number(raw);
      if (!Number.isFinite(v)) throw new CalcError(`Bad number “${raw}”`);
      out.push({ k: "num", v, pos });
      continue;
    }

    if (isIdentStart(c)) {
      let j = i + 1;
      while (j < n && isIdent(src[j])) j++;
      const word = src.slice(i, j);
      if (word === "xor") out.push({ k: "op", v: "xor", pos });
      else out.push({ k: "id", v: word, pos });
      i = j;
      continue;
    }

    throw new CalcError(`Unexpected “${c}”`);
  }

  out.push({ k: "eof", pos: n });
  return out;
}

function isDigit(c: string) {
  return c >= "0" && c <= "9";
}
function isHex(c: string) {
  return isDigit(c) || (c >= "a" && c <= "f") || (c >= "A" && c <= "F");
}
function isIdentStart(c: string) {
  return (c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || c === "_";
}
function isIdent(c: string) {
  return isIdentStart(c) || isDigit(c);
}

class Parser {
  i = 0;
  toks: Tok[];
  constructor(toks: Tok[]) {
    this.toks = toks;
  }

  peek(): Tok {
    return this.toks[this.i] ?? { k: "eof", pos: 0 };
  }
  eat(): Tok {
    return this.toks[this.i++] ?? { k: "eof", pos: 0 };
  }

  parseStmt(): Stmt {
    const t = this.peek();
    const n = this.toks[this.i + 1];
    if (t.k === "id" && n?.k === "op" && n.v === "=") {
      const name = t.v;
      if (RESERVED.has(name)) throw new CalcError(`${name} is reserved`);
      this.eat();
      this.eat();
      const expr = this.parseExpr();
      this.end();
      return { kind: "assign", name, expr };
    }
    const expr = this.parseExpr();
    this.end();
    return { kind: "expr", expr };
  }

  end() {
    const t = this.peek();
    if (t.k !== "eof") {
      if (t.k === "op" && t.v === "=") {
        throw new CalcError("Use == to compare. A single = assigns a name.");
      }
      const label = t.k === "op" ? t.v : t.k === "id" ? t.v : t.k;
      throw new CalcError(`Unexpected “${label}”`);
    }
  }

  parseExpr(): Ast {
    return this.parseOr();
  }

  parseOr(): Ast {
    let left = this.parseXor();
    while (this.isOp("|")) {
      this.eat();
      left = { kind: "bin", op: "|", left, right: this.parseXor() };
    }
    return left;
  }
  parseXor(): Ast {
    let left = this.parseAnd();
    while (this.isOp("xor")) {
      this.eat();
      left = { kind: "bin", op: "xor", left, right: this.parseAnd() };
    }
    return left;
  }
  parseAnd(): Ast {
    let left = this.parseEq();
    while (this.isOp("&")) {
      this.eat();
      left = { kind: "bin", op: "&", left, right: this.parseEq() };
    }
    return left;
  }
  parseEq(): Ast {
    let left = this.parseRel();
    while (this.isOp("==") || this.isOp("!=")) {
      const op = this.eat();
      if (op.k !== "op") break;
      left = { kind: "bin", op: op.v as "==" | "!=", left, right: this.parseRel() };
    }
    return left;
  }
  parseRel(): Ast {
    let left = this.parseShift();
    while (this.isOp("<") || this.isOp(">") || this.isOp("<=") || this.isOp(">=")) {
      const op = this.eat();
      if (op.k !== "op") break;
      left = {
        kind: "bin",
        op: op.v as "<" | ">" | "<=" | ">=",
        left,
        right: this.parseShift(),
      };
    }
    return left;
  }
  parseShift(): Ast {
    let left = this.parseAdd();
    while (this.isOp("<<") || this.isOp(">>")) {
      const op = this.eat();
      if (op.k !== "op") break;
      left = { kind: "bin", op: op.v as "<<" | ">>", left, right: this.parseAdd() };
    }
    return left;
  }
  parseAdd(): Ast {
    let left = this.parseMul();
    while (this.isOp("+") || this.isOp("-")) {
      const op = this.eat();
      if (op.k !== "op") break;
      left = { kind: "bin", op: op.v as "+" | "-", left, right: this.parseMul() };
    }
    return left;
  }
  parseMul(): Ast {
    let left = this.parsePow();
    while (true) {
      if (this.isOp("*") || this.isOp("/") || this.isOp("%")) {
        const op = this.eat();
        if (op.k !== "op") break;
        left = { kind: "bin", op: op.v as "*" | "/" | "%", left, right: this.parsePow() };
        continue;
      }
      if (this.startsAtom()) {
        left = { kind: "bin", op: "*", left, right: this.parsePow() };
        continue;
      }
      break;
    }
    return left;
  }
  parsePow(): Ast {
    if (this.isOp("+") || this.isOp("-") || this.isOp("~") || this.isOp("√")) {
      const op = this.eat();
      if (op.k !== "op") throw new CalcError("Broken prefix");
      const expr = this.parsePow();
      if (op.v === "√") return { kind: "call", name: "sqrt", args: [expr] };
      if (op.v === "~") return { kind: "unary", op: "~", expr };
      return { kind: "unary", op: op.v as "+" | "-", expr };
    }
    let left = this.parsePost();
    if (this.isOp("^") || this.isOp("**")) {
      const op = this.eat();
      void op;
      left = { kind: "bin", op: "^", left, right: this.parsePow() };
    }
    return left;
  }
  parsePost(): Ast {
    let left = this.parsePrimary();
    while (this.isOp("!") || this.isOp("²")) {
      const op = this.eat();
      if (op.k === "op" && op.v === "!") left = { kind: "fact", expr: left };
      else left = { kind: "bin", op: "^", left, right: { kind: "num", value: 2 } };
    }
    return left;
  }
  parsePrimary(): Ast {
    const t = this.peek();
    if (t.k === "num") {
      this.eat();
      return { kind: "num", value: t.v };
    }
    if (t.k === "id") {
      this.eat();
      if (this.peek().k === "lp") {
        this.eat();
        const args: Ast[] = [];
        if (this.peek().k !== "rp") {
          args.push(this.parseExpr());
          while (this.peek().k === "comma") {
            this.eat();
            args.push(this.parseExpr());
          }
        }
        if (this.peek().k !== "rp") throw new CalcError("Missing )");
        this.eat();
        return { kind: "call", name: t.v, args };
      }
      return { kind: "name", name: t.v };
    }
    if (t.k === "lp") {
      this.eat();
      const expr = this.parseExpr();
      if (this.peek().k !== "rp") throw new CalcError("Missing )");
      this.eat();
      return expr;
    }
    if (t.k === "eof") throw new CalcError("Expression ended early");
    const label = t.k === "op" ? t.v : t.k;
    throw new CalcError(`Unexpected “${label}”`);
  }

  isOp(v: string) {
    const t = this.peek();
    return t.k === "op" && t.v === v;
  }
  startsAtom() {
    const t = this.peek();
    if (t.k === "num" || t.k === "id" || t.k === "lp") return true;
    return t.k === "op" && (t.v === "√" || t.v === "~");
  }
}

export function splitStatements(src: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (c === ";" && depth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

export function parseProgram(src: string): Stmt[] {
  const parts = splitStatements(src);
  if (parts.length === 0) throw new CalcError("Enter an expression");
  return parts.map((part) => new Parser(tokenize(part)).parseStmt());
}

function toRad(x: number, angle: Angle) {
  if (angle === "DEG") return (x * Math.PI) / 180;
  if (angle === "GRAD") return (x * Math.PI) / 200;
  return x;
}
function fromRad(x: number, angle: Angle) {
  if (angle === "DEG") return (x * 180) / Math.PI;
  if (angle === "GRAD") return (x * 200) / Math.PI;
  return x;
}

const LANCZOS = [
  676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

function gamma(z: number): number {
  if (z < 0.5) {
    const s = Math.sin(Math.PI * z);
    if (s === 0) throw new CalcError("Factorial domain");
    return Math.PI / (s * gamma(1 - z));
  }
  z -= 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < LANCZOS.length; i++) x += LANCZOS[i] / (z + i + 1);
  const t = z + LANCZOS.length - 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}

function factorial(n: number): number {
  if (!Number.isFinite(n)) throw new CalcError("Factorial domain");
  if (n < 0 && Number.isInteger(n)) throw new CalcError("Factorial domain");
  if (Number.isInteger(n) && n >= 0) {
    if (n > 170) return Infinity;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  const g = gamma(n + 1);
  if (!Number.isFinite(g) && g !== Infinity) throw new CalcError("Factorial domain");
  return g;
}

function reqInt(n: number, label: string): number {
  if (!Number.isFinite(n) || Math.abs(n - Math.round(n)) > 1e-8) {
    throw new CalcError(`${label} needs an integer`);
  }
  const r = Math.round(n);
  if (!Number.isSafeInteger(r)) throw new CalcError(`${label} is outside safe integer range`);
  return r;
}

function asI32(n: number): number {
  const r = reqInt(n, "Bitwise");
  const b = BigInt(r) & 0xffffffffn;
  const signed = b >= 0x80000000n ? b - 0x100000000n : b;
  return Number(signed);
}

function gcd2(a: number, b: number): number {
  let x = Math.abs(reqInt(a, "gcd"));
  let y = Math.abs(reqInt(b, "gcd"));
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

function ncr(n0: number, k0: number): number {
  const n = reqInt(n0, "nCr");
  let k = reqInt(k0, "nCr");
  if (n < 0 || k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

function npr(n0: number, k0: number): number {
  const n = reqInt(n0, "nPr");
  const k = reqInt(k0, "nPr");
  if (n < 0 || k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r *= n - i + 1;
  return r;
}

function domain(n: number, what: string): number {
  if (Number.isNaN(n)) throw new CalcError(`${what}: domain error`);
  return n;
}

export function evalAst(ast: Ast, scope: Scope): number {
  switch (ast.kind) {
    case "num":
      return ast.value;
    case "name": {
      if (ast.name === "ans") return scope.ans;
      if (Object.prototype.hasOwnProperty.call(scope.vars, ast.name)) return scope.vars[ast.name];
      if (ast.name in CONSTANTS) return CONSTANTS[ast.name];
      if (FUNCTIONS.has(ast.name)) throw new CalcError(`${ast.name} needs parentheses`);
      throw new CalcError(`Unknown “${ast.name}”`);
    }
    case "unary": {
      const v = evalAst(ast.expr, scope);
      if (ast.op === "+") return v;
      if (ast.op === "-") return -v;
      return ~asI32(v);
    }
    case "fact":
      return factorial(evalAst(ast.expr, scope));
    case "bin": {
      const l = evalAst(ast.left, scope);
      const r = evalAst(ast.right, scope);
      switch (ast.op) {
        case "+":
          return l + r;
        case "-":
          return l - r;
        case "*":
          return l * r;
        case "/":
          if (r === 0) throw new CalcError("Division by zero");
          return l / r;
        case "%":
          if (r === 0) throw new CalcError("Division by zero");
          return l - r * Math.floor(l / r);
        case "^":
          return domain(Math.pow(l, r), "Power");
        case "&":
          return asI32(l) & asI32(r);
        case "|":
          return asI32(l) | asI32(r);
        case "xor":
          return asI32(l) ^ asI32(r);
        case "<<":
          return asI32(l) << (asI32(r) & 31);
        case ">>":
          return asI32(l) >> (asI32(r) & 31);
        case "<":
          return l < r ? 1 : 0;
        case ">":
          return l > r ? 1 : 0;
        case "<=":
          return l <= r ? 1 : 0;
        case ">=":
          return l >= r ? 1 : 0;
        case "==":
          return l === r ? 1 : 0;
        case "!=":
          return l !== r ? 1 : 0;
        default:
          throw new CalcError("Unknown operator");
      }
    }
    case "call":
      return evalCall(ast.name, ast.args.map((a) => evalAst(a, scope)), scope.angle);
    default:
      throw new CalcError("Broken expression");
  }
}

function evalCall(name: string, args: number[], angle: Angle): number {
  const n1 = () => {
    if (args.length !== 1) throw new CalcError(`${name} expects 1 argument`);
    return args[0];
  };
  const n2 = () => {
    if (args.length !== 2) throw new CalcError(`${name} expects 2 arguments`);
    return args as [number, number];
  };
  switch (name) {
    case "sin":
      return Math.sin(toRad(n1(), angle));
    case "cos":
      return Math.cos(toRad(n1(), angle));
    case "tan":
      return Math.tan(toRad(n1(), angle));
    case "asin":
      return fromRad(domain(Math.asin(n1()), "asin"), angle);
    case "acos":
      return fromRad(domain(Math.acos(n1()), "acos"), angle);
    case "atan":
      return fromRad(Math.atan(n1()), angle);
    case "atan2": {
      const [y, x] = n2();
      return fromRad(Math.atan2(y, x), angle);
    }
    case "sinh":
      return Math.sinh(n1());
    case "cosh":
      return Math.cosh(n1());
    case "tanh":
      return Math.tanh(n1());
    case "ln": {
      const x = n1();
      if (x <= 0) throw new CalcError("ln: domain error");
      return Math.log(x);
    }
    case "log": {
      if (args.length === 1) {
        if (args[0] <= 0) throw new CalcError("log: domain error");
        return Math.log10(args[0]);
      }
      if (args.length === 2) {
        if (args[0] <= 0 || args[1] <= 0 || args[1] === 1) throw new CalcError("log: domain error");
        return Math.log(args[0]) / Math.log(args[1]);
      }
      throw new CalcError("log expects 1 or 2 arguments");
    }
    case "log2": {
      const x = n1();
      if (x <= 0) throw new CalcError("log2: domain error");
      return Math.log2(x);
    }
    case "exp":
      return Math.exp(n1());
    case "sqrt": {
      const x = n1();
      if (x < 0) throw new CalcError("sqrt: domain error");
      return Math.sqrt(x);
    }
    case "cbrt":
      return Math.cbrt(n1());
    case "abs":
      return Math.abs(n1());
    case "floor":
      return Math.floor(n1());
    case "ceil":
      return Math.ceil(n1());
    case "round":
      return Math.round(n1());
    case "trunc":
      return Math.trunc(n1());
    case "sign":
      return Math.sign(n1());
    case "min":
      if (args.length < 1) throw new CalcError("min needs arguments");
      return Math.min(...args);
    case "max":
      if (args.length < 1) throw new CalcError("max needs arguments");
      return Math.max(...args);
    case "hypot":
      if (args.length < 1) throw new CalcError("hypot needs arguments");
      return Math.hypot(...args);
    case "mod": {
      const [a, b] = n2();
      if (b === 0) throw new CalcError("Division by zero");
      return a - b * Math.floor(a / b);
    }
    case "pow": {
      const [a, b] = n2();
      return domain(Math.pow(a, b), "Power");
    }
    case "gcd": {
      const [a, b] = n2();
      return gcd2(a, b);
    }
    case "lcm": {
      const [a, b] = n2();
      const g = gcd2(a, b);
      if (g === 0) return 0;
      return Math.abs((a / g) * b);
    }
    case "ncr": {
      const [a, b] = n2();
      return ncr(a, b);
    }
    case "npr": {
      const [a, b] = n2();
      return npr(a, b);
    }
    case "clamp": {
      if (args.length !== 3) throw new CalcError("clamp expects 3 arguments");
      const [x, a, b] = args;
      return Math.min(Math.max(x, a), b);
    }
    case "deg":
      return (n1() * 180) / Math.PI;
    case "rad":
      return (n1() * Math.PI) / 180;
    case "mean": {
      if (args.length < 1) throw new CalcError("mean needs arguments");
      return args.reduce((s, v) => s + v, 0) / args.length;
    }
    case "rand":
      if (args.length !== 0) throw new CalcError("rand takes no arguments");
      return Math.random();
    default:
      throw new CalcError(`Unknown function “${name}”`);
  }
}

export type RunResult = {
  value: number;
  display: string;
  scope: Scope;
  program: Stmt[];
};

export function execute(program: Stmt[], scope: Scope): RunResult {
  let next: Scope = {
    angle: scope.angle,
    ans: scope.ans,
    vars: { ...scope.vars },
  };
  let value = next.ans;
  for (const stmt of program) {
    if (stmt.kind === "assign") {
      value = evalAst(stmt.expr, next);
      next = { ...next, vars: { ...next.vars, [stmt.name]: value } };
    } else {
      value = evalAst(stmt.expr, next);
    }
  }
  if (!Number.isFinite(value) && !Number.isNaN(value)) {
    /* infinities are displayable */
  }
  next = { ...next, ans: value };
  return { value, display: formatNum(value), scope: next, program };
}

export function run(source: string, scope: Scope): RunResult {
  return execute(parseProgram(source), scope);
}

export function errorMessage(err: unknown): string {
  if (err instanceof CalcError) return err.message;
  if (err instanceof Error) return err.message;
  return "Could not evaluate";
}
