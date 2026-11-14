import { CONSTANTS, type Angle, type Ast, type BinOp, type Stmt } from "./engine.ts";

export type TongueId =
  | "javascript"
  | "typescript"
  | "python"
  | "rust"
  | "go"
  | "c"
  | "cpp"
  | "java"
  | "kotlin"
  | "swift"
  | "csharp"
  | "ruby"
  | "php"
  | "lua"
  | "haskell"
  | "elixir"
  | "scala"
  | "r"
  | "julia"
  | "matlab"
  | "fortran"
  | "sql"
  | "perl"
  | "zig"
  | "dart"
  | "ocaml"
  | "clojure"
  | "awk"
  | "wolfram"
  | "assembly";

export type Snippet = {
  id: TongueId;
  name: string;
  family: string;
  code: string;
};

type CallFn = (name: string, args: string[]) => string;
type BinFn = (op: BinOp, l: string, r: string) => string;

type Flavor = {
  id: TongueId;
  name: string;
  family: string;
  pi: string;
  e: string;
  inf: string;
  floatInts: boolean;
  scientific: "e" | "d" | "wolfram";
  call: CallFn;
  bin: BinFn;
  neg: (x: string) => string;
  not: (x: string) => string;
  fact: (x: string) => string;
  comment: string;
};

const INLINED = new Set(Object.keys(CONSTANTS));

function numLit(n: number, f: Flavor): string {
  if (!Number.isFinite(n)) {
    if (n > 0) return f.inf;
    return `(-${f.inf})`;
  }
  const neg = Object.is(n, -0) ? false : n < 0;
  const a = Math.abs(n);
  let body: string;
  if (Number.isInteger(a) && a < 1e15) {
    if (f.scientific === "d") body = `${a}.0d0`;
    else if (f.floatInts) body = `${a}.0`;
    else body = String(a);
  } else if (f.scientific === "wolfram") {
    const [m, e] = a.toExponential(12).split("e");
    const mant = m.replace(/\.?0+$/, "");
    body = `${mant}*10^${Number(e)}`;
  } else {
    let exp = a.toExponential(12).replace(/(\.\d*?)0+e/, "$1e").replace(/\.e/, "e").replace("e+", "e");
    if (f.floatInts && /^\d+e/.test(exp)) exp = exp.replace("e", ".0e");
    if (f.scientific === "d") exp = exp.replace(/e/, "d");
    body = exp;
  }
  return neg ? `(-${body})` : body;
}

function dot(prefix: string, names: Record<string, string>, extra?: CallFn): CallFn {
  return (name, args) => {
    if (extra) {
      const hit = extra(name, args);
      if (hit) return hit;
    }
    if (name === "log" && args.length === 2) {
      const ln = names.ln ?? "log";
      return `(${prefix}${ln}(${args[0]}) / ${prefix}${ln}(${args[1]}))`;
    }
    const fn = names[name];
    if (!fn) return bareFallback(name, args);
    return `${prefix}${fn}(${args.join(", ")})`;
  };
}

function bareFallback(name: string, args: string[]): string {
  return `${name}(${args.join(", ")})`;
}

function ternaryCmp(op: string, l: string, r: string, one: string, zero: string): string {
  return `(${l} ${op} ${r} ? ${one} : ${zero})`;
}

function stdBin(f: Flavor, xor = "^", eq = "==", ne = "!=", mod?: (l: string, r: string) => string): BinFn {
  const one = numLit(1, f);
  const zero = numLit(0, f);
  return (op, l, r) => {
    switch (op) {
      case "+":
        return `${l} + ${r}`;
      case "-":
        return `${l} - ${r}`;
      case "*":
        return `${l} * ${r}`;
      case "/":
        return `${l} / ${r}`;
      case "%":
        return mod ? mod(l, r) : `${l} % ${r}`;
      case "^":
        return f.call("pow", [l, r]);
      case "&":
        return `${l} & ${r}`;
      case "|":
        return `${l} | ${r}`;
      case "xor":
        return `${l} ${xor} ${r}`;
      case "<<":
        return `${l} << ${r}`;
      case ">>":
        return `${l} >> ${r}`;
      case "<":
      case ">":
      case "<=":
      case ">=":
        return ternaryCmp(op, l, r, one, zero);
      case "==":
        return ternaryCmp(eq, l, r, one, zero);
      case "!=":
        return ternaryCmp(ne, l, r, one, zero);
      default:
        return `${l} ${op} ${r}`;
    }
  };
}

const ELE: Record<string, string> = {
  sin: "sin",
  cos: "cos",
  tan: "tan",
  asin: "asin",
  acos: "acos",
  atan: "atan",
  atan2: "atan2",
  sinh: "sinh",
  cosh: "cosh",
  tanh: "tanh",
  ln: "log",
  log: "log10",
  log2: "log2",
  exp: "exp",
  sqrt: "sqrt",
  cbrt: "cbrt",
  abs: "abs",
  floor: "floor",
  ceil: "ceil",
  round: "round",
  trunc: "trunc",
  sign: "sign",
  min: "min",
  max: "max",
  hypot: "hypot",
  pow: "pow",
  rand: "random",
};

function pascal(map: Record<string, string>, over: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) out[k] = v[0].toUpperCase() + v.slice(1);
  return { ...out, ...over };
}

function commentOf(mark: string, note: string): string {
  return note
    .split("\n")
    .map((line) => `${mark} ${line}`)
    .join("\n");
}

function baseFlavor(partial: Omit<Flavor, "bin" | "neg" | "not"> & { xor?: string; eq?: string; ne?: string; mod?: (l: string, r: string) => string; neg?: (x: string) => string; not?: (x: string) => string }): Flavor {
  const f = partial as Flavor;
  f.neg = partial.neg ?? ((x) => `-(${x})`);
  f.not = partial.not ?? ((x) => `~(${x})`);
  f.bin = stdBin(f, partial.xor ?? "^", partial.eq ?? "==", partial.ne ?? "!=", partial.mod);
  return f;
}

const FLAVORS: Flavor[] = [
  baseFlavor({
    id: "javascript",
    name: "JavaScript",
    family: "Script",
    pi: "Math.PI",
    e: "Math.E",
    inf: "Infinity",
    floatInts: false,
    scientific: "e",
    comment: "//",
    fact: (x) => `polyFact(${x})`,
    call: dot("Math.", { ...ELE, rand: "random" }, (name, args) => {
      if (name === "gcd") return `polyGcd(${args.join(", ")})`;
      if (name === "lcm") return `polyLcm(${args.join(", ")})`;
      if (name === "ncr") return `polyNcr(${args.join(", ")})`;
      if (name === "npr") return `polyNpr(${args.join(", ")})`;
      if (name === "mod") return `((${args[0]}) - (${args[1]}) * Math.floor((${args[0]}) / (${args[1]})))`;
      return "";
    }),
  }),
  baseFlavor({
    id: "typescript",
    name: "TypeScript",
    family: "Script",
    pi: "Math.PI",
    e: "Math.E",
    inf: "Infinity",
    floatInts: false,
    scientific: "e",
    comment: "//",
    fact: (x) => `polyFact(${x})`,
    call: dot("Math.", { ...ELE, rand: "random" }, (name, args) => {
      if (name === "gcd") return `polyGcd(${args.join(", ")})`;
      if (name === "lcm") return `polyLcm(${args.join(", ")})`;
      if (name === "ncr") return `polyNcr(${args.join(", ")})`;
      if (name === "npr") return `polyNpr(${args.join(", ")})`;
      if (name === "mod") return `((${args[0]}) - (${args[1]}) * Math.floor((${args[0]}) / (${args[1]})))`;
      return "";
    }),
  }),
  baseFlavor({
    id: "python",
    name: "Python",
    family: "Script",
    pi: "math.pi",
    e: "math.e",
    inf: "math.inf",
    floatInts: false,
    scientific: "e",
    comment: "#",
    fact: (x) => `math.gamma((${x}) + 1)`,
    call: dot("math.", { ...ELE, rand: "random", ceil: "ceil", trunc: "trunc" }, (name, args) => {
      if (name === "gcd") return `math.gcd(${args.join(", ")})`;
      if (name === "lcm") return `math.lcm(${args.join(", ")})`;
      if (name === "ncr") return `math.comb(${args.join(", ")})`;
      if (name === "npr") return `math.perm(${args.join(", ")})`;
      if (name === "sign") return `(0 if ${args[0]} == 0 else math.copysign(1, ${args[0]}))`;
      if (name === "mod") return `((${args[0]}) - (${args[1]}) * math.floor((${args[0]}) / (${args[1]})))`;
      return "";
    }),
  }),
  baseFlavor({
    id: "ruby",
    name: "Ruby",
    family: "Script",
    pi: "Math::PI",
    e: "Math::E",
    inf: "Float::INFINITY",
    floatInts: false,
    scientific: "e",
    comment: "#",
    fact: (x) => `(1..(${x}).to_i).reduce(1, :*)`,
    call: dot("Math.", { ...ELE, rand: "rand" }, (name, args) => {
      if (name === "mod") return `((${args[0]}) - (${args[1]}) * ((${args[0]}) / (${args[1]})).floor)`;
      if (name === "log2") return `(Math.log(${args[0]}) / Math.log(2))`;
      return "";
    }),
  }),
  baseFlavor({
    id: "php",
    name: "PHP",
    family: "Script",
    pi: "M_PI",
    e: "M_E",
    inf: "INF",
    floatInts: false,
    scientific: "e",
    comment: "//",
    fact: (x) => `tgamma((${x}) + 1)`,
    not: (x) => `~(${x})`,
    call: dot("", { ...ELE, rand: "mt_rand" }, (name, args) => {
      if (name === "rand") return `(mt_rand() / mt_getrandmax())`;
      if (name === "log2") return `(log(${args[0]}) / log(2))`;
      if (name === "trunc") return `floor(abs(${args[0]})) * (${args[0]} < 0 ? -1 : 1)`;
      return "";
    }),
  }),
  baseFlavor({
    id: "perl",
    name: "Perl",
    family: "Script",
    pi: "atan2(0, -1)",
    e: "exp(1)",
    inf: '"inf"',
    floatInts: false,
    scientific: "e",
    comment: "#",
    fact: (x) => `exp(lgamma((${x}) + 1))`,
    call: dot("", { ...ELE, ln: "log", log: "log10", rand: "rand", trunc: "int" }, (name, args) => {
      if (name === "log10") return `(log(${args[0]}) / log(10))`;
      if (name === "log" && args.length === 1) return `(log(${args[0]}) / log(10))`;
      if (name === "log2") return `(log(${args[0]}) / log(2))`;
      if (name === "cbrt") return `((${args[0]}) ** (1/3))`;
      if (name === "hypot") return `sqrt((${args[0]})**2 + (${args[1] ?? "0"})**2)`;
      return "";
    }),
  }),
  baseFlavor({
    id: "lua",
    name: "Lua",
    family: "Script",
    pi: "math.pi",
    e: "math.exp(1)",
    inf: "math.huge",
    floatInts: false,
    scientific: "e",
    comment: "--",
    fact: (x) => `poly_fact(${x})`,
    xor: "~",
    call: dot("math.", { ...ELE, ln: "log", rand: "random" }, (name, args) => {
      if (name === "log" && args.length === 1) return `(math.log(${args[0]}, 10))`;
      if (name === "log2") return `math.log(${args[0]}, 2)`;
      if (name === "log" && args.length === 2) return `math.log(${args[0]}, ${args[1]})`;
      if (name === "ln") return `math.log(${args[0]})`;
      if (name === "cbrt") return `((${args[0]}) ^ (1/3))`;
      if (name === "trunc") return `math.modf(${args[0]})`;
      if (name === "sign") return `(${args[0]} > 0 and 1 or ${args[0]} < 0 and -1 or 0)`;
      return "";
    }),
  }),
  baseFlavor({
    id: "awk",
    name: "AWK",
    family: "Script",
    pi: "atan2(0, -1)",
    e: "exp(1)",
    inf: "\"inf\"",
    floatInts: false,
    scientific: "e",
    comment: "#",
    fact: (x) => `exp(lgamma((${x}) + 1))`,
    call: (name, args) => {
      const map: Record<string, string> = {
        sin: "sin",
        cos: "cos",
        tan: "sin",
        atan2: "atan2",
        ln: "log",
        exp: "exp",
        sqrt: "sqrt",
        floor: "int",
        abs: "sqrt",
      };
      if (name === "tan") return `(sin(${args[0]}) / cos(${args[0]}))`;
      if (name === "log" && args.length === 1) return `(log(${args[0]}) / log(10))`;
      if (name === "log2") return `(log(${args[0]}) / log(2))`;
      if (name === "abs") return `((${args[0]}) < 0 ? -(${args[0]}) : (${args[0]}))`;
      if (name === "pow") return `((${args[0]}) ^ (${args[1]}))`;
      if (name === "sqrt") return `sqrt(${args[0]})`;
      if (name === "cbrt") return `((${args[0]}) ^ (1/3))`;
      const fn = map[name];
      if (!fn) return bareFallback(name, args);
      return `${fn}(${args.join(", ")})`;
    },
  }),
  baseFlavor({
    id: "rust",
    name: "Rust",
    family: "Systems",
    pi: "std::f64::consts::PI",
    e: "std::f64::consts::E",
    inf: "f64::INFINITY",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `libm::tgamma(${x} + 1.0)`,
    call: dot("f64::", { ...ELE, ln: "ln", sign: "signum", rand: "rand" }, (name, args) => {
      if (name === "pow") return `(${args[0]}).powf(${args[1]})`;
      if (name === "rand") return `rand::random::<f64>()`;
      if (name === "log" && args.length === 2) return `(${args[0]}).log(${args[1]})`;
      return "";
    }),
  }),
  baseFlavor({
    id: "go",
    name: "Go",
    family: "Systems",
    pi: "math.Pi",
    e: "math.E",
    inf: "math.Inf(1)",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `math.Gamma(${x} + 1)`,
    call: dot(
      "math.",
      pascal(ELE, { ln: "Log", log: "Log10", log2: "Log2", abs: "Abs", ceil: "Ceil", sign: "Signbit", trunc: "Trunc", rand: "rand" }),
      (name, args) => {
        if (name === "pow") return `math.Pow(${args[0]}, ${args[1]})`;
        if (name === "sign") return `math.Copysign(1, ${args[0]})`;
        if (name === "rand") return `rand.Float64()`;
        return "";
      },
    ),
  }),
  baseFlavor({
    id: "c",
    name: "C",
    family: "Systems",
    pi: "M_PI",
    e: "M_E",
    inf: "INFINITY",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `tgamma(${x} + 1)`,
    call: dot("", { ...ELE, ln: "log", abs: "fabs", rand: "rand" }, (name, args) => {
      if (name === "rand") return `((double) rand() / RAND_MAX)`;
      if (name === "cbrt") return `cbrt(${args[0]})`;
      return "";
    }),
  }),
  baseFlavor({
    id: "cpp",
    name: "C++",
    family: "Systems",
    pi: "std::numbers::pi",
    e: "std::numbers::e",
    inf: "std::numeric_limits<double>::infinity()",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `std::tgamma(${x} + 1)`,
    call: dot("std::", { ...ELE, ln: "log", abs: "fabs", rand: "rand" }, (name, args) => {
      if (name === "rand") return `std::uniform_real_distribution<double>(0, 1)(rng)`;
      return "";
    }),
  }),
  baseFlavor({
    id: "zig",
    name: "Zig",
    family: "Systems",
    pi: "std.math.pi",
    e: "std.math.e",
    inf: "std.math.inf(f64)",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `std.math.gamma(${x} + 1)`,
    call: dot("std.math.", { ...ELE, ln: "ln", log: "log10", sign: "sign", trunc: "trunc" }, (name, args) => {
      if (name === "pow") return `std.math.pow(f64, ${args[0]}, ${args[1]})`;
      if (name === "rand") return `rng.random().float(f64)`;
      return "";
    }),
  }),
  baseFlavor({
    id: "java",
    name: "Java",
    family: "Application",
    pi: "Math.PI",
    e: "Math.E",
    inf: "Double.POSITIVE_INFINITY",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `gamma(${x} + 1)`,
    call: dot("Math.", { ...ELE, ln: "log", log: "log10", sign: "signum", trunc: "rint", round: "rint" }, (name, args) => {
      if (name === "log2") return `(Math.log(${args[0]}) / Math.log(2))`;
      if (name === "rand") return `Math.random()`;
      return "";
    }),
  }),
  baseFlavor({
    id: "kotlin",
    name: "Kotlin",
    family: "Application",
    pi: "PI",
    e: "E",
    inf: "Double.POSITIVE_INFINITY",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `gamma(${x} + 1)`,
    call: dot("", { ...ELE, ln: "ln", log: "log10", sign: "sign", rand: "random" }, (name, args) => {
      if (name === "pow") return `(${args[0]}).pow(${args[1]})`;
      if (name === "rand") return `Random.nextDouble()`;
      return "";
    }),
  }),
  baseFlavor({
    id: "csharp",
    name: "C#",
    family: "Application",
    pi: "Math.PI",
    e: "Math.E",
    inf: "double.PositiveInfinity",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `gamma(${x} + 1)`,
    call: dot(
      "Math.",
      pascal(ELE, { ln: "Log", log: "Log10", ceil: "Ceiling", sign: "Sign", trunc: "Truncate", rand: "rand" }),
      (name, args) => {
        if (name === "pow") return `Math.Pow(${args[0]}, ${args[1]})`;
        if (name === "rand") return `Random.Shared.NextDouble()`;
        if (name === "log2") return `Math.Log2(${args[0]})`;
        return "";
      },
    ),
  }),
  baseFlavor({
    id: "scala",
    name: "Scala",
    family: "Application",
    pi: "math.Pi",
    e: "math.E",
    inf: "Double.PositiveInfinity",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `gamma(${x} + 1)`,
    call: dot("math.", { ...ELE, ln: "log", log: "log10", sign: "signum", rand: "random" }, (name, args) => {
      if (name === "pow") return `math.pow(${args[0]}, ${args[1]})`;
      if (name === "log2") return `(math.log(${args[0]}) / math.log(2))`;
      if (name === "rand") return `math.random()`;
      return "";
    }),
  }),
  baseFlavor({
    id: "swift",
    name: "Swift",
    family: "Application",
    pi: "Double.pi",
    e: "M_E",
    inf: "Double.infinity",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `tgamma(${x} + 1)`,
    call: dot("", { ...ELE, ln: "log", log: "log10", rand: "rand" }, (name, args) => {
      if (name === "pow") return `pow(${args[0]}, ${args[1]})`;
      if (name === "sign") return `(${args[0]} < 0 ? -1.0 : ${args[0]} > 0 ? 1.0 : 0.0)`;
      if (name === "rand") return `Double.random(in: 0..<1)`;
      return "";
    }),
  }),
  baseFlavor({
    id: "dart",
    name: "Dart",
    family: "Application",
    pi: "math.pi",
    e: "math.e",
    inf: "double.infinity",
    floatInts: true,
    scientific: "e",
    comment: "//",
    fact: (x) => `gamma(${x} + 1)`,
    call: dot("math.", { ...ELE, ln: "log", log: "log", sign: "sign" }, (name, args) => {
      if (name === "log" && args.length === 1) return `(math.log(${args[0]}) / math.ln10)`;
      if (name === "log2") return `(math.log(${args[0]}) / math.ln2)`;
      if (name === "pow") return `math.pow(${args[0]}, ${args[1]})`;
      if (name === "rand") return `math.Random().nextDouble()`;
      if (name === "trunc") return `${args[0]}.truncateToDouble()`;
      return "";
    }),
  }),
  baseFlavor({
    id: "haskell",
    name: "Haskell",
    family: "Functional",
    pi: "pi",
    e: "exp 1",
    inf: "1/0",
    floatInts: false,
    scientific: "e",
    comment: "--",
    fact: (x) => `exp (logGamma ((${x}) + 1))`,
    neg: (x) => `negate (${x})`,
    not: (x) => `complement (round (${x}))`,
    call: (name, args) => {
      const one = (fn: string) => `${fn} (${args[0]})`;
      switch (name) {
        case "sin":
        case "cos":
        case "tan":
        case "asin":
        case "acos":
        case "atan":
        case "sinh":
        case "cosh":
        case "tanh":
        case "exp":
        case "sqrt":
        case "abs":
          return one(name);
        case "ln":
          return one("log");
        case "log":
          return args.length === 2 ? `(log (${args[0]}) / log (${args[1]}))` : `(log (${args[0]}) / log 10)`;
        case "log2":
          return one("logBase 2");
        case "floor":
          return `fromIntegral (floor (${args[0]}) :: Integer)`;
        case "ceil":
          return `fromIntegral (ceiling (${args[0]}) :: Integer)`;
        case "round":
          return `fromIntegral (round (${args[0]}) :: Integer)`;
        case "trunc":
          return `fromIntegral (truncate (${args[0]}) :: Integer)`;
        case "sign":
          return `signum (${args[0]})`;
        case "min":
          return `min (${args[0]}) (${args[1] ?? args[0]})`;
        case "max":
          return `max (${args[0]}) (${args[1] ?? args[0]})`;
        case "pow":
          return `((${args[0]}) ** (${args[1]}))`;
        case "atan2":
          return `atan2 (${args[0]}) (${args[1]})`;
        case "hypot":
          return `hypot (${args[0]}) (${args[1] ?? "0"})`;
        case "cbrt":
          return `((${args[0]}) ** (1/3))`;
        case "rand":
          return `unsafePerformIO (randomIO :: IO Double)`;
        default:
          return bareFallback(name, args);
      }
    },
  }),
  baseFlavor({
    id: "ocaml",
    name: "OCaml",
    family: "Functional",
    pi: "Float.pi",
    e: "Float.exp 1.",
    inf: "infinity",
    floatInts: true,
    scientific: "e",
    comment: "(*",
    fact: (x) => `(Float.exp (log_gamma (${x} +. 1.)))`,
    neg: (x) => `-. (${x})`,
    call: (name, args) => {
      const map: Record<string, string> = {
        sin: "sin",
        cos: "cos",
        tan: "tan",
        asin: "asin",
        acos: "acos",
        atan: "atan",
        sinh: "sinh",
        cosh: "cosh",
        tanh: "tanh",
        ln: "log",
        exp: "exp",
        sqrt: "sqrt",
        abs: "abs_float",
        floor: "floor",
        ceil: "ceil",
      };
      if (name === "pow") return `((${args[0]}) ** (${args[1]}))`;
      if (name === "log" && args.length === 1) return `(log (${args[0]}) /. log 10.)`;
      if (name === "log2") return `(log (${args[0]}) /. log 2.)`;
      if (name === "atan2") return `atan2 (${args[0]}) (${args[1]})`;
      if (name === "hypot") return `hypot (${args[0]}) (${args[1] ?? "0."})`;
      if (name === "min") return `min (${args[0]}) (${args[1] ?? args[0]})`;
      if (name === "max") return `max (${args[0]}) (${args[1] ?? args[0]})`;
      if (name === "cbrt") return `((${args[0]}) ** (1. /. 3.))`;
      if (name === "sign") return `Float.copy_sign 1. (${args[0]})`;
      if (name === "rand") return `Random.float 1.`;
      const fn = map[name];
      if (!fn) return bareFallback(name, args.map((a) => a));
      return `${fn} (${args[0]})`;
    },
  }),
  baseFlavor({
    id: "elixir",
    name: "Elixir",
    family: "Functional",
    pi: ":math.pi()",
    e: ":math.exp(1)",
    inf: ":infinity",
    floatInts: false,
    scientific: "e",
    comment: "#",
    fact: (x) => `:math.exp(:math.log((${x}) + 1))`,
    call: (name, args) => {
      const one = (fn: string) => `:math.${fn}(${args[0]})`;
      switch (name) {
        case "sin":
        case "cos":
        case "tan":
        case "asin":
        case "acos":
        case "atan":
        case "sinh":
        case "cosh":
        case "tanh":
        case "exp":
        case "sqrt":
          return one(name);
        case "ln":
          return one("log");
        case "log":
          return args.length === 2
            ? `(:math.log(${args[0]}) / :math.log(${args[1]}))`
            : `(:math.log(${args[0]}) / :math.log(10))`;
        case "log2":
          return `(:math.log(${args[0]}) / :math.log(2))`;
        case "abs":
          return `abs(${args[0]})`;
        case "floor":
          return `Float.floor(${args[0]})`;
        case "ceil":
          return `Float.ceil(${args[0]})`;
        case "round":
          return `Float.round(${args[0]})`;
        case "pow":
          return `:math.pow(${args[0]}, ${args[1]})`;
        case "atan2":
          return `:math.atan2(${args[0]}, ${args[1]})`;
        case "min":
          return `min(${args[0]}, ${args[1] ?? args[0]})`;
        case "max":
          return `max(${args[0]}, ${args[1] ?? args[0]})`;
        case "cbrt":
          return `:math.pow(${args[0]}, 1/3)`;
        case "rand":
          return `:rand.uniform()`;
        default:
          return bareFallback(name, args);
      }
    },
  }),
  baseFlavor({
    id: "clojure",
    name: "Clojure",
    family: "Functional",
    pi: "Math/PI",
    e: "Math/E",
    inf: "Double/POSITIVE_INFINITY",
    floatInts: false,
    scientific: "e",
    comment: ";",
    fact: (x) => `(Math/exp (Math/log (+ ${x} 1)))`,
    neg: (x) => `(- ${x})`,
    not: (x) => `(bit-not (long ${x}))`,
    call: (name, args) => {
      const j = (fn: string) => `(Math/${fn} ${args.join(" ")})`;
      switch (name) {
        case "sin":
        case "cos":
        case "tan":
        case "asin":
        case "acos":
        case "atan":
        case "sinh":
        case "cosh":
        case "tanh":
        case "exp":
        case "sqrt":
        case "cbrt":
          return j(name);
        case "ln":
          return j("log");
        case "log":
          return args.length === 2 ? `(/ (Math/log ${args[0]}) (Math/log ${args[1]}))` : `(Math/log10 ${args[0]})`;
        case "log2":
          return `(/ (Math/log ${args[0]}) (Math/log 2))`;
        case "abs":
          return `(abs ${args[0]})`;
        case "floor":
          return `(Math/floor ${args[0]})`;
        case "ceil":
          return `(Math/ceil ${args[0]})`;
        case "round":
          return `(Math/rint ${args[0]})`;
        case "pow":
          return `(Math/pow ${args[0]} ${args[1]})`;
        case "atan2":
          return `(Math/atan2 ${args[0]} ${args[1]})`;
        case "min":
          return `(min ${args.join(" ")})`;
        case "max":
          return `(max ${args.join(" ")})`;
        case "hypot":
          return `(Math/hypot ${args.join(" ")})`;
        case "sign":
          return `(Math/signum ${args[0]})`;
        case "rand":
          return `(rand)`;
        default:
          return `(${name} ${args.join(" ")})`;
      }
    },
  }),
  baseFlavor({
    id: "r",
    name: "R",
    family: "Scientific",
    pi: "pi",
    e: "exp(1)",
    inf: "Inf",
    floatInts: false,
    scientific: "e",
    comment: "#",
    fact: (x) => `factorial(${x})`,
    call: dot("", { ...ELE, ln: "log", log: "log10", rand: "runif" }, (name, args) => {
      if (name === "rand") return `runif(1)`;
      if (name === "sign") return `sign(${args[0]})`;
      if (name === "pow") return `((${args[0]}) ^ (${args[1]}))`;
      return "";
    }),
  }),
  baseFlavor({
    id: "julia",
    name: "Julia",
    family: "Scientific",
    pi: "π",
    e: "ℯ",
    inf: "Inf",
    floatInts: false,
    scientific: "e",
    comment: "#",
    fact: (x) => `gamma((${x}) + 1)`,
    call: dot("", { ...ELE, ln: "log", log: "log10", rand: "rand" }, (name, args) => {
      if (name === "pow") return `((${args[0]}) ^ (${args[1]}))`;
      return "";
    }),
  }),
  baseFlavor({
    id: "matlab",
    name: "MATLAB",
    family: "Scientific",
    pi: "pi",
    e: "exp(1)",
    inf: "Inf",
    floatInts: false,
    scientific: "e",
    comment: "%",
    fact: (x) => `gamma((${x}) + 1)`,
    call: dot("", { ...ELE, ln: "log", log: "log10", rand: "rand", trunc: "fix" }, (name, args) => {
      if (name === "pow") return `((${args[0]}) ^ (${args[1]}))`;
      if (name === "hypot") return `hypot(${args.join(", ")})`;
      return "";
    }),
  }),
  baseFlavor({
    id: "fortran",
    name: "Fortran",
    family: "Scientific",
    pi: "acos(-1.0d0)",
    e: "exp(1.0d0)",
    inf: "huge(1.0d0)",
    floatInts: true,
    scientific: "d",
    comment: "!",
    fact: (x) => `gamma(${x} + 1.0d0)`,
    call: dot("", { ...ELE, ln: "log", log: "log10", ceil: "ceiling", rand: "rand", abs: "abs" }, (name, args) => {
      if (name === "pow") return `((${args[0]}) ** (${args[1]}))`;
      if (name === "log2") return `(log(${args[0]}) / log(2.0d0))`;
      if (name === "cbrt") return `((${args[0]}) ** (1.0d0/3.0d0))`;
      if (name === "rand") return `rand()`;
      return "";
    }),
  }),
  baseFlavor({
    id: "wolfram",
    name: "Wolfram",
    family: "Scientific",
    pi: "Pi",
    e: "E",
    inf: "Infinity",
    floatInts: false,
    scientific: "wolfram",
    comment: "(*",
    fact: (x) => `(${x})!`,
    not: (x) => `BitNot[Floor[${x}]]`,
    call: (name, args) => {
      const w = (fn: string) => `${fn}[${args.join(", ")}]`;
      switch (name) {
        case "sin":
          return w("Sin");
        case "cos":
          return w("Cos");
        case "tan":
          return w("Tan");
        case "asin":
          return w("ArcSin");
        case "acos":
          return w("ArcCos");
        case "atan":
          return w("ArcTan");
        case "atan2":
          return `ArcTan[${args[1]}, ${args[0]}]`;
        case "sinh":
          return w("Sinh");
        case "cosh":
          return w("Cosh");
        case "tanh":
          return w("Tanh");
        case "ln":
          return w("Log");
        case "log":
          return args.length === 2 ? `Log[${args[1]}, ${args[0]}]` : w("Log10");
        case "log2":
          return w("Log2");
        case "exp":
          return w("Exp");
        case "sqrt":
          return w("Sqrt");
        case "cbrt":
          return `(${args[0]})^(1/3)`;
        case "abs":
          return w("Abs");
        case "floor":
          return w("Floor");
        case "ceil":
          return w("Ceiling");
        case "round":
          return w("Round");
        case "sign":
          return w("Sign");
        case "min":
          return w("Min");
        case "max":
          return w("Max");
        case "pow":
          return `(${args[0]})^(${args[1]})`;
        case "hypot":
          return `Sqrt[${args.map((a) => `(${a})^2`).join(" + ")}]`;
        case "rand":
          return "RandomReal[]";
        default:
          return `${name}[${args.join(", ")}]`;
      }
    },
  }),
  baseFlavor({
    id: "sql",
    name: "SQL",
    family: "Scientific",
    pi: "PI()",
    e: "EXP(1)",
    inf: "'Infinity'",
    floatInts: false,
    scientific: "e",
    comment: "--",
    fact: (x) => `EXP(LN((${x}) + 1))`,
    call: (name, args) => {
      const s = (fn: string) => `${fn}(${args.join(", ")})`;
      switch (name) {
        case "sin":
          return s("SIN");
        case "cos":
          return s("COS");
        case "tan":
          return s("TAN");
        case "asin":
          return s("ASIN");
        case "acos":
          return s("ACOS");
        case "atan":
          return s("ATAN");
        case "atan2":
          return `ATAN2(${args[0]}, ${args[1]})`;
        case "ln":
          return s("LN");
        case "log":
          return args.length === 2 ? `(LN(${args[0]}) / LN(${args[1]}))` : s("LOG");
        case "log2":
          return `(LN(${args[0]}) / LN(2))`;
        case "exp":
          return s("EXP");
        case "sqrt":
          return s("SQRT");
        case "abs":
          return s("ABS");
        case "floor":
          return s("FLOOR");
        case "ceil":
          return s("CEILING");
        case "round":
          return s("ROUND");
        case "pow":
          return `POWER(${args[0]}, ${args[1]})`;
        case "sign":
          return s("SIGN");
        case "min":
          return `LEAST(${args.join(", ")})`;
        case "max":
          return `GREATEST(${args.join(", ")})`;
        case "cbrt":
          return `POWER(${args[0]}, 1.0/3.0)`;
        default:
          return s(name.toUpperCase());
      }
    },
  }),
];

function patchSpecialBins() {
  const py = FLAVORS.find((f) => f.id === "python")!;
  const one = () => numLit(1, py);
  const zero = () => numLit(0, py);
  py.bin = (op, l, r) => {
    if (op === "<" || op === ">" || op === "<=" || op === ">=") {
      return `(${one()} if ${l} ${op} ${r} else ${zero()})`;
    }
    if (op === "==") return `(${one()} if ${l} == ${r} else ${zero()})`;
    if (op === "!=") return `(${one()} if ${l} != ${r} else ${zero()})`;
    if (op === "^") return py.call("pow", [l, r]);
    if (op === "xor") return `${l} ^ ${r}`;
    return stdBin(py)(op, l, r);
  };
  const lua = FLAVORS.find((f) => f.id === "lua")!;
  lua.bin = (op, l, r) => {
    if (["<", ">", "<=", ">="].includes(op)) return `((${l} ${op} ${r}) and 1 or 0)`;
    if (op === "==") return `((${l} == ${r}) and 1 or 0)`;
    if (op === "!=") return `((${l} ~= ${r}) and 1 or 0)`;
    if (op === "^") return `(${l}) ^ (${r})`;
    if (op === "xor") return `${l} ~ ${r}`;
    return stdBin(lua, "~", "==", "~=")(op, l, r);
  };
  const hs = FLAVORS.find((f) => f.id === "haskell")!;
  hs.bin = (op, l, r) => {
    if (["<", ">", "<=", ">="].includes(op) || op === "==" || op === "!=") {
      const o = op === "!=" ? "/=" : op;
      return `(if ${l} ${o} ${r} then 1 else 0)`;
    }
    if (op === "^") return `((${l}) ** (${r}))`;
    if (op === "%") return `mod (floor ${l}) (floor ${r})`;
    if (op === "&") return `fromIntegral ((round ${l}) .&. (round ${r}))`;
    if (op === "|") return `fromIntegral ((round ${l}) .|. (round ${r}))`;
    if (op === "xor") return `fromIntegral (xor (round ${l}) (round ${r}))`;
    return `${l} ${op} ${r}`;
  };
  const oc = FLAVORS.find((f) => f.id === "ocaml")!;
  oc.bin = (op, l, r) => {
    const map: Partial<Record<BinOp, string>> = {
      "+": "+.",
      "-": "-.",
      "*": "*.",
      "/": "/.",
    };
    if (map[op]) return `${l} ${map[op]} ${r}`;
    if (op === "^") return `((${l}) ** (${r}))`;
    if (op === "%") return `mod_float (${l}) (${r})`;
    if (["<", ">", "<=", ">="].includes(op) || op === "==" || op === "!=") {
      const o = op === "==" ? "=" : op === "!=" ? "<>" : op;
      return `(if ${l} ${o} ${r} then 1. else 0.)`;
    }
    if (op === "&") return `float_of_int (int_of_float (${l}) land int_of_float (${r}))`;
    if (op === "|") return `float_of_int (int_of_float (${l}) lor int_of_float (${r}))`;
    if (op === "xor") return `float_of_int (int_of_float (${l}) lxor int_of_float (${r}))`;
    return `${l} ${op} ${r}`;
  };
  const clj = FLAVORS.find((f) => f.id === "clojure")!;
  clj.bin = (op, l, r) => {
    const m: Partial<Record<BinOp, string>> = {
      "+": "+",
      "-": "-",
      "*": "*",
      "/": "/",
      "%": "mod",
      "&": "bit-and",
      "|": "bit-or",
      xor: "bit-xor",
      "<<": "bit-shift-left",
      ">>": "bit-shift-right",
    };
    if (op === "^") return `(Math/pow ${l} ${r})`;
    if (["<", ">", "<=", ">="].includes(op) || op === "==" || op === "!=") {
      const o = op === "==" ? "=" : op === "!=" ? "not=" : op;
      return `(if (${o} ${l} ${r}) 1 0)`;
    }
    return `(${m[op] ?? op} ${l} ${r})`;
  };
  const sql = FLAVORS.find((f) => f.id === "sql")!;
  sql.bin = (op, l, r) => {
    if (op === "^") return `POWER(${l}, ${r})`;
    if (op === "%") return `MOD(${l}, ${r})`;
    if (["<", ">", "<=", ">="].includes(op) || op === "==" || op === "!=") {
      const o = op === "==" ? "=" : op === "!=" ? "<>" : op;
      return `CASE WHEN ${l} ${o} ${r} THEN 1 ELSE 0 END`;
    }
    if (op === "&") return `(${l} & ${r})`;
    if (op === "|") return `(${l} | ${r})`;
    if (op === "xor") return `(${l} # ${r})`;
    return `(${l} ${op} ${r})`;
  };
  const wf = FLAVORS.find((f) => f.id === "wolfram")!;
  wf.bin = (op, l, r) => {
    if (op === "^") return `(${l})^(${r})`;
    if (op === "%") return `Mod[${l}, ${r}]`;
    if (["<", ">", "<=", ">="].includes(op) || op === "==" || op === "!=") {
      return `If[${l} ${op} ${r}, 1, 0]`;
    }
    if (op === "&") return `BitAnd[Floor[${l}], Floor[${r}]]`;
    if (op === "|") return `BitOr[Floor[${l}], Floor[${r}]]`;
    if (op === "xor") return `BitXor[Floor[${l}], Floor[${r}]]`;
    if (op === "<<") return `BitShiftLeft[Floor[${l}], ${r}]`;
    if (op === ">>") return `BitShiftRight[Floor[${l}], ${r}]`;
    return `${l} ${op} ${r}`;
  };
  const awk = FLAVORS.find((f) => f.id === "awk")!;
  awk.bin = (op, l, r) => {
    if (op === "^") return `((${l}) ^ (${r}))`;
    if (["<", ">", "<=", ">="].includes(op)) return `(${l} ${op} ${r} ? 1 : 0)`;
    if (op === "==" || op === "!=") return `(${l} ${op} ${r} ? 1 : 0)`;
    return stdBin(awk)(op, l, r);
  };
  const fort = FLAVORS.find((f) => f.id === "fortran")!;
  fort.bin = (op, l, r) => {
    if (op === "^") return `((${l}) ** (${r}))`;
    if (op === "%") return `mod(${l}, ${r})`;
    if (["<", ">", "<=", ">="].includes(op) || op === "==" || op === "!=") {
      const o = op === "==" ? "==" : op === "!=" ? "/=" : op;
      return `merge(${numLit(1, fort)}, ${numLit(0, fort)}, ${l} ${o} ${r})`;
    }
    if (op === "&") return `real(iand(int(${l}), int(${r})))`;
    if (op === "|") return `real(ior(int(${l}), int(${r})))`;
    if (op === "xor") return `real(ieor(int(${l}), int(${r})))`;
    return `${l} ${op} ${r}`;
  };
  const rust = FLAVORS.find((f) => f.id === "rust")!;
  const rustStd = rust.bin;
  rust.bin = (op, l, r) => {
    if (op === "^") return `(${l}).powf(${r})`;
    if (op === "&" || op === "|" || op === "xor" || op === "<<" || op === ">>") {
      const sym = op === "xor" ? "^" : op;
      return `((${l} as i32) ${sym} (${r} as i32)) as f64`;
    }
    return rustStd(op, l, r);
  };
  const go = FLAVORS.find((f) => f.id === "go")!;
  const goStd = go.bin;
  go.bin = (op, l, r) => {
    if (op === "^") return `math.Pow(${l}, ${r})`;
    if (op === "&" || op === "|" || op === "xor" || op === "<<" || op === ">>") {
      const sym = op === "xor" ? "^" : op;
      return `float64(int32(${l}) ${sym} int32(${r}))`;
    }
    return goStd(op, l, r);
  };
}

patchSpecialBins();

const PREC: Record<string, number> = {
  "|": 1,
  xor: 2,
  "&": 3,
  "==": 4,
  "!=": 4,
  "<": 5,
  ">": 5,
  "<=": 5,
  ">=": 5,
  "<<": 6,
  ">>": 6,
  "+": 7,
  "-": 7,
  "*": 8,
  "/": 8,
  "%": 8,
  "^": 10,
};

function emitExpr(ast: Ast, f: Flavor, angle: Angle): string {
  switch (ast.kind) {
    case "num":
      return numLit(ast.value, f);
    case "name":
      return emitName(ast.name, f);
    case "unary": {
      const inner = emitExpr(ast.expr, f, angle);
      if (ast.op === "+") return inner;
      if (ast.op === "-") return f.neg(inner);
      return f.not(inner);
    }
    case "fact":
      return f.fact(emitExpr(ast.expr, f, angle));
    case "call": {
      const args = ast.args.map((a) => emitExpr(a, f, angle));
      if (ast.name === "deg") return `((${args[0]}) * ${numLit(180, f)} / ${f.pi})`;
      if (ast.name === "rad") return `((${args[0]}) * ${f.pi} / ${numLit(180, f)})`;
      if (ast.name === "mean") {
        return `((${args.join(" + ")}) / ${numLit(args.length, f)})`;
      }
      if (ast.name === "clamp") {
        return f.call("min", [f.call("max", [args[0], args[1]]), args[2]]);
      }
      const turn = angle === "DEG" ? numLit(180, f) : numLit(200, f);
      const bake = (a: string) => `((${a}) * ${f.pi} / ${turn})`;
      const unbake = (call: string) => `((${call}) * ${turn} / ${f.pi})`;
      if ((ast.name === "sin" || ast.name === "cos" || ast.name === "tan") && angle !== "RAD") {
        return f.call(ast.name, args.map(bake));
      }
      if ((ast.name === "asin" || ast.name === "acos" || ast.name === "atan" || ast.name === "atan2") && angle !== "RAD") {
        return unbake(f.call(ast.name, args));
      }
      return f.call(ast.name, args);
    }
    case "bin": {
      const l = side(ast.left, ast.op, "L", f, angle);
      const r = side(ast.right, ast.op, "R", f, angle);
      return f.bin(ast.op, l, r);
    }
    default:
      return "0";
  }
}

function side(child: Ast, parent: BinOp, which: "L" | "R", f: Flavor, angle: Angle): string {
  const s = emitExpr(child, f, angle);
  if (child.kind !== "bin") return s;
  const cp = PREC[child.op];
  const pp = PREC[parent];
  if (cp < pp) return `(${s})`;
  if (cp > pp) return s;
  const rightAssoc = parent === "^";
  if (rightAssoc ? which === "L" : which === "R") return `(${s})`;
  return s;
}

function emitName(name: string, f: Flavor): string {
  if (name === "pi") return f.pi;
  if (name === "e") return f.e;
  if (name === "tau") return `(${numLit(2, f)} * ${f.pi})`;
  if (name === "phi") return `((${numLit(1, f)} + ${f.call("sqrt", [numLit(5, f)])}) / ${numLit(2, f)})`;
  if (name === "inf") return f.inf;
  if (INLINED.has(name)) return numLit(CONSTANTS[name], f);
  return name;
}

function walk(ast: Ast, fn: (a: Ast) => void) {
  fn(ast);
  if (ast.kind === "unary" || ast.kind === "fact") walk(ast.expr, fn);
  else if (ast.kind === "bin") {
    walk(ast.left, fn);
    walk(ast.right, fn);
  } else if (ast.kind === "call") ast.args.forEach((a) => walk(a, fn));
}

function programUses(stmts: Stmt[], pred: (a: Ast) => boolean): boolean {
  for (const s of stmts) {
    let hit = false;
    walk(s.expr, (a) => {
      if (pred(a)) hit = true;
    });
    if (hit) return true;
  }
  return false;
}

function freeParams(stmts: Stmt[]): string[] {
  const bound = new Set<string>();
  const found = new Set<string>();
  for (const s of stmts) {
    walk(s.expr, (a) => {
      if (a.kind === "name" && !INLINED.has(a.name) && !bound.has(a.name)) found.add(a.name);
    });
    if (s.kind === "assign") bound.add(s.name);
  }
  return [...found].sort();
}

function noteFor(angle: Angle, f: Flavor): string {
  const angleLine =
    angle === "RAD"
      ? "Angle mode RAD. Trig matches the bench."
      : `Angle mode ${angle}. Trig arguments are converted so this matches the bench.`;
  const lines = [`POLYMATH · ${f.name}`, angleLine, "Bitwise on the bench is 32-bit signed."];
  return lines.map((l) => (f.comment === "(*" ? `(* ${l} *)` : `${f.comment} ${l}`)).join("\n");
}

function jsHelpers(usesFact: boolean, usesDisc: boolean): string {
  const parts: string[] = [];
  if (usesFact) {
    parts.push(`function polyFact(n) {
  if (!Number.isInteger(n) || n < 0) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}`);
  }
  if (usesDisc) {
    parts.push(`function polyGcd(a, b) {
  a = Math.abs(a); b = Math.abs(b);
  while (b) { const t = b; b = a % b; a = t; }
  return a;
}
function polyLcm(a, b) { const g = polyGcd(a, b); return g === 0 ? 0 : Math.abs(a / g * b); }
function polyNcr(n, k) {
  if (k < 0 || n < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return r;
}
function polyNpr(n, k) {
  if (k < 0 || n < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r *= n - i + 1;
  return r;
}`);
  }
  return parts.join("\n\n");
}

function wrapSnippet(f: Flavor, angle: Angle, stmts: Stmt[], params: string[]): string {
  const decls: string[] = [];
  let result = "0";
  stmts.forEach((s, i) => {
    const expr = emitExpr(s.kind === "assign" ? s.expr : s.expr, f, angle);
    const last = i === stmts.length - 1;
    if (s.kind === "assign" && !last) decls.push(assignLine(f, s.name, expr));
    else if (s.kind === "assign" && last) {
      decls.push(assignLine(f, s.name, expr));
      result = s.name;
    } else if (last) result = expr;
  });

  const usesFact = programUses(stmts, (a) => a.kind === "fact");
  const usesDisc = programUses(stmts, (a) => a.kind === "call" && ["gcd", "lcm", "ncr", "npr"].includes(a.name));
  const header = noteFor(angle, f);
  const helper =
    f.id === "javascript" || f.id === "typescript" ? jsHelpers(usesFact, usesDisc) : "";

  return finish(f, header, helper, decls, result, params);
}

function assignLine(f: Flavor, name: string, expr: string): string {
  switch (f.id) {
    case "python":
    case "ruby":
    case "lua":
    case "haskell":
    case "elixir":
    case "r":
    case "julia":
    case "matlab":
    case "awk":
      return `${name} = ${expr}`;
    case "ocaml":
      return `let ${name} = ${expr} in`;
    case "clojure":
      return `${name} ${expr}`;
    case "wolfram":
      return `${name} = ${expr}`;
    case "sql":
      return expr;
    case "fortran":
      return `${name} = ${expr}`;
    case "go":
      return `${name} := ${expr}`;
    case "rust":
    case "swift":
    case "kotlin":
    case "scala":
    case "dart":
      return `let ${name} = ${expr};`;
    default:
      return `const ${name} = ${expr};`;
  }
}

function finish(f: Flavor, header: string, helper: string, decls: string[], result: string, params: string[]): string {
  const p = params.join(", ");
  const declBlock = decls.filter(Boolean);
  switch (f.id) {
    case "javascript":
      return join([
        header,
        helper,
        params.length
          ? `function polymath(${p}) {\n${indent([...declBlock, `return ${result};`])}\n}`
          : `${declBlock.join("\n")}${declBlock.length ? "\n" : ""}const result = ${result};`,
      ]);
    case "typescript":
      return join([
        header,
        helper,
        params.length
          ? `function polymath(${params.map((n) => `${n}: number`).join(", ")}): number {\n${indent([...declBlock, `return ${result};`])}\n}`
          : `${declBlock.join("\n")}${declBlock.length ? "\n" : ""}const result: number = ${result};`,
      ]);
    case "python":
      return join([
        header,
        "import math",
        params.length
          ? `def polymath(${p}):\n${indent([...declBlock, `return ${result}`])}`
          : `${declBlock.join("\n")}${declBlock.length ? "\n" : ""}result = ${result}`,
      ]);
    case "ruby":
      return join([
        header,
        params.length
          ? `def polymath(${p})\n${indent([...declBlock, result])}\nend`
          : `${declBlock.join("\n")}${declBlock.length ? "\n" : ""}result = ${result}`,
      ]);
    case "php":
      return join([
        header,
        params.length
          ? `function polymath(${params.map((n) => `float $${n}`).join(", ")}): float {\n${indent([...declBlock.map((d) => d.replaceAll("const ", "$").replace(" =", " =")), `return ${result};`])}\n}`
          : `<?php\n${resultPhp(declBlock, result)}`,
      ]);
    case "perl":
      return join([
        header,
        params.length
          ? `sub polymath {\n  my (${params.map((n) => `$${n}`).join(", ")}) = @_;\n  return ${result};\n}`
          : `my $result = ${result};`,
      ]);
    case "lua":
      return join([
        header,
        params.length
          ? `function polymath(${p})\n${indent([...declBlock, `return ${result}`])}\nend`
          : `${declBlock.join("\n")}${declBlock.length ? "\n" : ""}result = ${result}`,
      ]);
    case "awk":
      return join([header, `awk 'BEGIN { print ${result.replaceAll("'", `"'"'"'`)} }'`]);
    case "rust":
      return join([
        header,
        params.length
          ? `fn polymath(${params.map((n) => `${n}: f64`).join(", ")}) -> f64 {\n${indent([...declBlock, result])}\n}`
          : `fn main() {\n${indent([...declBlock, `let result = ${result};`, `println!("{result}");`])}\n}`,
      ]);
    case "go":
      return join([
        header,
        "package main",
        'import "math"',
        params.length
          ? `func polymath(${params.map((n) => `${n} float64`).join(", ")}) float64 {\n${indent([...declBlock, `return ${result}`])}\n}`
          : `func main() {\n${indent([`result := ${result}`, `_ = result`])}\n}`,
      ]);
    case "c":
      return join([
        header,
        "#include <math.h>",
        params.length
          ? `double polymath(${params.map((n) => `double ${n}`).join(", ")}) {\n${indent([...declBlock.map(cDecl), `return ${result};`])}\n}`
          : `double result = ${result};`,
      ]);
    case "cpp":
      return join([
        header,
        "#include <cmath>",
        "#include <numbers>",
        params.length
          ? `double polymath(${params.map((n) => `double ${n}`).join(", ")}) {\n${indent([...declBlock.map(cDecl), `return ${result};`])}\n}`
          : `double result = ${result};`,
      ]);
    case "zig":
      return join([
        header,
        'const std = @import("std");',
        params.length
          ? `fn polymath(${params.map((n) => `${n}: f64`).join(", ")}) f64 {\n${indent([...declBlock, `return ${result};`])}\n}`
          : `const result = ${result};`,
      ]);
    case "java":
      return join([
        header,
        params.length
          ? `static double polymath(${params.map((n) => `double ${n}`).join(", ")}) {\n${indent([...declBlock.map(cDecl), `return ${result};`])}\n}`
          : `double result = ${result};`,
      ]);
    case "kotlin":
      return join([
        header,
        "import kotlin.math.*",
        params.length
          ? `fun polymath(${params.map((n) => `${n}: Double`).join(", ")}): Double {\n${indent([...declBlock, `return ${result}`])}\n}`
          : `val result = ${result}`,
      ]);
    case "csharp":
      return join([
        header,
        params.length
          ? `static double Polymath(${params.map((n) => `double ${n}`).join(", ")}) {\n${indent([...declBlock.map(cDecl), `return ${result};`])}\n}`
          : `double result = ${result};`,
      ]);
    case "scala":
      return join([
        header,
        params.length
          ? `def polymath(${params.map((n) => `${n}: Double`).join(", ")}): Double = {\n${indent([...declBlock, result])}\n}`
          : `val result = ${result}`,
      ]);
    case "swift":
      return join([
        header,
        "import Foundation",
        params.length
          ? `func polymath(${params.map((n) => `${n}: Double`).join(", ")}) -> Double {\n${indent([...declBlock, `return ${result}`])}\n}`
          : `let result = ${result}`,
      ]);
    case "dart":
      return join([
        header,
        "import 'dart:math' as math;",
        params.length
          ? `double polymath(${params.map((n) => `double ${n}`).join(", ")}) {\n${indent([...declBlock, `return ${result};`])}\n}`
          : `final result = ${result};`,
      ]);
    case "haskell":
      return join([
        header,
        params.length ? `polymath ${params.join(" ")} = ${result}` : `result = ${result}`,
      ]);
    case "ocaml":
      return join([
        header.replace("(* POLYMATH", "(* POLYMATH").replace(/\n\(\*/g, "\n(*"),
        params.length
          ? `let polymath ${params.join(" ")} = ${result}`
          : `let result = ${result}`,
      ]);
    case "elixir":
      return join([
        header,
        params.length ? `def polymath(${p}), do: ${result}` : `result = ${result}`,
      ]);
    case "clojure":
      return join([
        header,
        params.length ? `(defn polymath [${p}]\n  ${result})` : `(def result ${result})`,
      ]);
    case "r":
      return join([
        header,
        params.length ? `polymath <- function(${p}) {\n${indent([`return(${result})`])}\n}` : `result <- ${result}`,
      ]);
    case "julia":
      return join([
        header,
        params.length
          ? `function polymath(${p})\n${indent([...declBlock, result])}\nend`
          : `${declBlock.join("\n")}${declBlock.length ? "\n" : ""}result = ${result}`,
      ]);
    case "matlab":
      return join([
        header,
        params.length
          ? `function out = polymath(${p})\n${indent([...declBlock, `out = ${result};`])}\nend`
          : `result = ${result};`,
      ]);
    case "fortran":
      return join([
        header,
        params.length
          ? `function polymath(${p}) result(out)\n  implicit none\n  real(8) :: ${params.join(", ")}, out\n  out = ${result}\nend function`
          : `result = ${result}`,
      ]);
    case "wolfram":
      return join([
        header,
        params.length ? `polymath[${params.join(", ")}] := ${result}` : `result = ${result}`,
      ]);
    case "sql":
      return join([
        header,
        params.length
          ? `-- bind ${params.join(", ")} in the host query\nSELECT ${result} AS result;`
          : `SELECT ${result} AS result;`,
      ]);
    default:
      return join([header, result]);
  }
}

function cDecl(line: string): string {
  return line.startsWith("const ") ? `double ${line.slice(6).replace(/;$/, "")};` : line;
}

function resultPhp(decls: string[], result: string): string {
  const body = decls.map((d) => d.replace(/^const /, "$").replace(/;$/, "") + ";");
  body.push(`$result = ${result};`);
  return body.join("\n");
}

function indent(lines: string[]): string {
  return lines
    .filter(Boolean)
    .map((l) =>
      l
        .split("\n")
        .map((x) => `  ${x}`)
        .join("\n"),
    )
    .join("\n");
}

function join(parts: string[]): string {
  return parts.filter((p) => p && p.trim()).join("\n\n");
}

function sketch(ast: Ast, out: string[]) {
  switch (ast.kind) {
    case "num":
      out.push(`push ${ast.value}`);
      break;
    case "name":
      out.push(`push ${ast.name}`);
      break;
    case "unary":
      sketch(ast.expr, out);
      out.push(ast.op === "-" ? "neg" : ast.op === "~" ? "bitnot" : "nop");
      break;
    case "fact":
      sketch(ast.expr, out);
      out.push("factorial");
      break;
    case "call":
      ast.args.forEach((a) => sketch(a, out));
      out.push(`call ${ast.name}/${ast.args.length}`);
      break;
    case "bin":
      sketch(ast.left, out);
      sketch(ast.right, out);
      out.push(ast.op);
      break;
    default:
      break;
  }
}

function emitAssembly(stmts: Stmt[], angle: Angle): string {
  const lines: string[] = [
    "; POLYMATH · stack sketch",
    `; Angle mode ${angle}. Not assembled — a postfix lowering of the formula.`,
    ";",
  ];
  const last = stmts[stmts.length - 1];
  const stack: string[] = [];
  sketch(last.expr, stack);
  for (const step of stack) lines.push(`; ${step}`);
  lines.push("; result");
  return lines.join("\n");
}

export const TONGUE_META: { id: TongueId; name: string; family: string }[] = [
  ...FLAVORS.map((f) => ({ id: f.id, name: f.name, family: f.family })),
  { id: "assembly", name: "Stack sketch", family: "Machine" },
];

export function emitAll(stmts: Stmt[], angle: Angle): Snippet[] {
  const params = freeParams(stmts);
  const out: Snippet[] = FLAVORS.map((f) => {
    try {
      return { id: f.id, name: f.name, family: f.family, code: wrapSnippet(f, angle, stmts, params) };
    } catch (err) {
      const message = err instanceof Error ? err.message : "emit failed";
      return { id: f.id, name: f.name, family: f.family, code: `${f.comment} ${message}` };
    }
  });
  out.push({
    id: "assembly",
    name: "Stack sketch",
    family: "Machine",
    code: emitAssembly(stmts, angle),
  });
  return out;
}

export function families(): string[] {
  const seen: string[] = [];
  for (const t of TONGUE_META) if (!seen.includes(t.family)) seen.push(t.family);
  return seen;
}
