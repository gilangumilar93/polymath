import { useEffect, useMemo, useRef, useState } from "react";
import {
  Binary,
  Calculator,
  ChartSpline,
  Grid3x3,
  Hash,
  Languages,
  Ruler,
  Sigma,
} from "lucide-react";
import { emitAll } from "@/lib/polymath/emit";
import {
  errorMessage,
  parseProgram,
  run,
  type Angle,
  type Scope,
} from "@/lib/polymath/engine";
import { formatNum } from "@/lib/polymath/format";
import { BitsDesk } from "./bits";
import { CipherDesk } from "./cipher-desk";
import { GraphDesk } from "./graph";
import { MatrixDesk } from "./matrix-desk";
import { TheoryDesk } from "./theory";
import { TonguesDesk } from "./tongues";
import { CopyButton } from "./ui";
import { UnitsDesk } from "./units-desk";

const BOOT = "phi^2 + sin(pi/2)";
const STORE = "polymath.v1";

type Desk = "bench" | "tongues" | "graph" | "bits" | "matrix" | "units" | "theory" | "cipher";

type Hist = { expr: string; result: string };

const DESKS: { id: Desk; label: string; icon: typeof Calculator }[] = [
  { id: "bench", label: "Bench", icon: Calculator },
  { id: "tongues", label: "Tongues", icon: Languages },
  { id: "graph", label: "Graph", icon: ChartSpline },
  { id: "bits", label: "Bits", icon: Binary },
  { id: "matrix", label: "Matrix", icon: Grid3x3 },
  { id: "units", label: "Units", icon: Ruler },
  { id: "theory", label: "Theory", icon: Sigma },
  { id: "cipher", label: "Cipher", icon: Hash },
];

const CHIPS: { label: string; text: string; kind: "val" | "op" }[] = [
  { label: "sin", text: "sin(", kind: "val" },
  { label: "cos", text: "cos(", kind: "val" },
  { label: "tan", text: "tan(", kind: "val" },
  { label: "ln", text: "ln(", kind: "val" },
  { label: "log", text: "log(", kind: "val" },
  { label: "√", text: "sqrt(", kind: "val" },
  { label: "^", text: "^", kind: "op" },
  { label: "!", text: "!", kind: "op" },
  { label: "π", text: "pi", kind: "val" },
  { label: "e", text: "e", kind: "val" },
  { label: "(", text: "(", kind: "val" },
  { label: ")", text: ")", kind: "val" },
  { label: "abs", text: "abs(", kind: "val" },
  { label: "gcd", text: "gcd(", kind: "val" },
  { label: "nCr", text: "ncr(", kind: "val" },
];

const LIBRARY: { title: string; items: { label: string; text: string }[] }[] = [
  {
    title: "Trigonometry",
    items: ["sin(", "cos(", "tan(", "asin(", "acos(", "atan(", "atan2(", "sinh(", "cosh(", "tanh("].map((text) => ({
      label: text.replace("(", ""),
      text,
    })),
  },
  {
    title: "Exp and discrete",
    items: ["ln(", "log(", "log2(", "exp(", "sqrt(", "cbrt(", "abs(", "floor(", "ceil(", "round(", "gcd(", "lcm(", "ncr(", "npr("].map(
      (text) => ({ label: text.replace("(", ""), text }),
    ),
  },
  {
    title: "Constants",
    items: [
      ["π", "pi"],
      ["e", "e"],
      ["τ", "tau"],
      ["φ", "phi"],
      ["ans", "ans"],
      ["c", "c"],
      ["G", "G"],
      ["h", "h"],
      ["ħ", "hbar"],
      ["Nₐ", "NA"],
      ["kᵦ", "kB"],
      ["qₑ", "qe"],
      ["g₀", "g0"],
      ["atm", "atm"],
    ].map(([label, text]) => ({ label, text })),
  },
];

type Key = {
  label: string;
  kind: "num" | "op" | "ghost" | "eq";
  text?: string;
  insert?: "val" | "op";
  action?: "ac" | "bs" | "eq";
};

const KEYS: Key[] = [
  { label: "AC", kind: "ghost", action: "ac" },
  { label: "DEL", kind: "ghost", action: "bs" },
  { label: "mod", kind: "op", text: "%", insert: "op" },
  { label: "÷", kind: "op", text: "/", insert: "op" },
  { label: "7", kind: "num", text: "7", insert: "val" },
  { label: "8", kind: "num", text: "8", insert: "val" },
  { label: "9", kind: "num", text: "9", insert: "val" },
  { label: "×", kind: "op", text: "*", insert: "op" },
  { label: "4", kind: "num", text: "4", insert: "val" },
  { label: "5", kind: "num", text: "5", insert: "val" },
  { label: "6", kind: "num", text: "6", insert: "val" },
  { label: "−", kind: "op", text: "-", insert: "op" },
  { label: "1", kind: "num", text: "1", insert: "val" },
  { label: "2", kind: "num", text: "2", insert: "val" },
  { label: "3", kind: "num", text: "3", insert: "val" },
  { label: "+", kind: "op", text: "+", insert: "op" },
  { label: "0", kind: "num", text: "0", insert: "val" },
  { label: ".", kind: "num", text: ".", insert: "val" },
  { label: "ans", kind: "ghost", text: "ans", insert: "val" },
  { label: "=", kind: "eq", action: "eq" },
];

function bootScope(): Scope {
  return { angle: "RAD", ans: 0, vars: {} };
}

function initial() {
  const out = run(BOOT, bootScope());
  return {
    expr: BOOT,
    angle: "RAD" as Angle,
    vars: out.scope.vars,
    ans: out.scope.ans,
    value: out.value,
    memory: 0,
    history: [{ expr: BOOT, result: out.display }] as Hist[],
    result: out.display,
    error: null as string | null,
    desk: "bench" as Desk,
  };
}

export function Polymath() {
  const boot = useMemo(initial, []);
  const [expr, setExpr] = useState(boot.expr);
  const [angle, setAngle] = useState<Angle>(boot.angle);
  const [vars, setVars] = useState<Record<string, number>>(boot.vars);
  const [ans, setAns] = useState(boot.ans);
  const [value, setValue] = useState(boot.value);
  const [memory, setMemory] = useState(boot.memory);
  const [history, setHistory] = useState<Hist[]>(boot.history);
  const [result, setResult] = useState<string | null>(boot.result);
  const [error, setError] = useState<string | null>(boot.error);
  const [desk, setDesk] = useState<Desk>(boot.desk);
  const [library, setLibrary] = useState(false);
  const [ready, setReady] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const exprRef = useRef(expr);
  exprRef.current = expr;

  function writeExpr(next: string) {
    exprRef.current = next;
    setExpr(next);
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const data = JSON.parse(raw) as Partial<{
          expr: string;
          angle: Angle;
          vars: Record<string, number>;
          ans: number;
          value: number;
          memory: number;
          history: Hist[];
          result: string | null;
          desk: Desk;
        }>;
        if (typeof data.expr === "string") setExpr(data.expr);
        if (data.angle === "DEG" || data.angle === "RAD" || data.angle === "GRAD") setAngle(data.angle);
        if (data.vars && typeof data.vars === "object") setVars(data.vars);
        if (typeof data.ans === "number") setAns(data.ans);
        if (typeof data.value === "number") setValue(data.value);
        if (typeof data.memory === "number") setMemory(data.memory);
        if (Array.isArray(data.history)) {
          const rows = data.history.filter(
            (row): row is Hist =>
              !!row && typeof row.expr === "string" && typeof row.result === "string",
          );
          setHistory(rows.slice(0, 40));
        }
        if (typeof data.result === "string" || data.result === null) setResult(data.result ?? null);
        if (DESKS.some((d) => d.id === data.desk) && data.desk) setDesk(data.desk);
      }
    } catch {
      /* keep the boot formula */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(
      STORE,
      JSON.stringify({ expr, angle, vars, ans, value, memory, history, result, desk }),
    );
  }, [ready, expr, angle, vars, ans, value, memory, history, result, desk]);

  function evaluate(source?: string, nextAngle: Angle = angle) {
    const src = source ?? exprRef.current;
    try {
      const out = run(src, { angle: nextAngle, ans, vars });
      setVars(out.scope.vars);
      setAns(out.scope.ans);
      setValue(out.value);
      setResult(out.display);
      setError(null);
      setHistory((h) => [{ expr: src.trim(), result: out.display }, ...h].slice(0, 40));
      requestAnimationFrame(() => inputRef.current?.select());
    } catch (err) {
      setError(errorMessage(err));
      setResult(null);
    }
  }

  function insert(text: string, kind: "val" | "op") {
    const cur = exprRef.current;
    const el = inputRef.current;
    const start = el?.selectionStart ?? cur.length;
    const end = el?.selectionEnd ?? cur.length;
    const all = cur.length > 0 && start === 0 && end === cur.length;
    let next = cur;
    let caret = next.length;
    if (all && kind === "op") {
      next = `ans${text}`;
      caret = next.length;
    } else if (all && kind === "val") {
      next = text;
      caret = text.length;
    } else {
      next = cur.slice(0, start) + text + cur.slice(end);
      caret = start + text.length;
    }
    writeExpr(next);
    setError(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  function backspace() {
    const cur = exprRef.current;
    const el = inputRef.current;
    const start = el?.selectionStart ?? cur.length;
    const end = el?.selectionEnd ?? cur.length;
    const next = start !== end ? cur.slice(0, start) + cur.slice(end) : cur.slice(0, Math.max(0, start - 1)) + cur.slice(end);
    const caret = start !== end ? start : Math.max(0, start - 1);
    writeExpr(next);
    requestAnimationFrame(() => el?.setSelectionRange(caret, caret));
  }

  function press(key: Key) {
    if (key.action === "ac") {
      writeExpr("");
      setError(null);
      inputRef.current?.focus();
      return;
    }
    if (key.action === "bs") {
      backspace();
      return;
    }
    if (key.action === "eq") {
      evaluate();
      return;
    }
    if (key.text && key.insert) insert(key.text, key.insert);
  }

  const names = Object.keys(vars);

  return (
    <main className="mx-auto min-h-screen w-full min-w-0 max-w-6xl overflow-x-clip px-3 pb-10 sm:px-6">
      <header className="pt-5 pb-3">
        <div className="flex items-start justify-between gap-3">
          <p className="font-display min-w-0 text-4xl leading-none tracking-wide text-paper">POLYMATH</p>
          <div className="flex shrink-0 gap-1" role="group" aria-label="Angle mode">
            {(["DEG", "RAD", "GRAD"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className="chip px-3"
                data-on={angle === mode}
                onClick={() => {
                  setAngle(mode);
                  evaluate(expr, mode);
                }}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-xs tracking-wide text-fog">Polyglot instrument · 30 languages</p>
      </header>

      <nav className="scroll-x mb-4 flex flex-nowrap gap-1.5 sm:flex-wrap" aria-label="Desks">
        {DESKS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="chip gap-2"
              data-on={desk === item.id}
              aria-pressed={desk === item.id}
              onClick={() => setDesk(item.id)}
            >
              <Icon aria-hidden size={16} strokeWidth={1.75} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {desk === "bench" ? (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            <div className="readout p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="quiet text-xs tracking-widest uppercase">Bench</p>
                <p className="quiet text-xs tabular-nums">
                  ans {formatNum(ans)} · M {formatNum(memory)}
                </p>
              </div>
              <input
                ref={inputRef}
                value={expr}
                aria-label="Expression"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className="w-full bg-transparent font-mono text-base text-ink outline-none"
                onChange={(e) => {
                  writeExpr(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    evaluate();
                  }
                }}
              />
              <p className="font-display mt-3 text-5xl leading-none break-all tabular-nums sm:text-6xl" aria-live="polite">
                {error ? "—" : result}
              </p>
              {error ? <p className="mt-2 text-sm">{error}</p> : null}
            </div>

            {names.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {names.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="chip"
                    onClick={() => {
                      const next = { ...vars };
                      delete next[name];
                      setVars(next);
                    }}
                  >
                    {name} = {formatNum(vars[name])} · clear
                  </button>
                ))}
              </div>
            ) : null}

            <div className="scroll-x mt-3 flex flex-nowrap gap-2 sm:flex-wrap">
              {CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  className="chip"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insert(chip.text, chip.kind)}
                >
                  {chip.label}
                </button>
              ))}
              <button type="button" className="chip" data-on={library} onClick={() => setLibrary((v) => !v)}>
                Library
              </button>
            </div>

            {library ? (
              <div className="panel mt-3 p-4">
                {LIBRARY.map((group) => (
                  <div key={group.title} className="mb-3 last:mb-0">
                    <p className="mb-2 text-xs tracking-widest text-fog uppercase">{group.title}</p>
                    <div className="flex flex-wrap gap-2">
                      {group.items.map((item) => (
                        <button
                          key={item.text}
                          type="button"
                          className="chip"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => insert(item.text, "val")}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="text-xs text-fog">
                  Assign with <span className="text-paper">name = expr</span>. Chain with semicolons. Bitwise on this desk
                  is 32-bit signed. Juxtaposition multiplies: 2π, 2(3+1).
                </p>
              </div>
            ) : null}

            <div className="mt-3 grid grid-cols-4 gap-2">
              {(
                [
                  ["M+", "add"],
                  ["M−", "sub"],
                  ["MR", "recall"],
                  ["MC", "clear"],
                ] as const
              ).map(([label, op]) => (
                <button
                  key={op}
                  type="button"
                  className="key"
                  data-k="ghost"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (op === "clear") setMemory(0);
                    if (op === "recall") insert(String(memory), "val");
                    if (op === "add" && result !== null) setMemory((m) => m + value);
                    if (op === "sub" && result !== null) setMemory((m) => m - value);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-2 grid grid-cols-4 gap-2">
              {KEYS.map((key) => (
                <button
                  key={key.label}
                  type="button"
                  className="key text-lg"
                  data-k={key.kind}
                  aria-label={key.action === "eq" ? "Evaluate" : key.action === "bs" ? "Backspace" : key.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => press(key)}
                >
                  {key.label}
                </button>
              ))}
            </div>

            <Tape history={history} onPick={(src) => { writeExpr(src); evaluate(src); }} />
          </div>
          <PreviewRail expr={expr} angle={angle} onOpen={() => setDesk("tongues")} />
        </div>
      ) : null}

      {desk === "tongues" ? (
        <div>
          <label className="mb-4 block">
            <span className="mb-1 block text-xs text-fog">Formula</span>
            <input
              className="field font-mono"
              value={expr}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(e) => writeExpr(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  evaluate();
                }
              }}
            />
          </label>
          {result && !error ? (
            <p className="mb-4 text-sm text-fog">
              Bench result <span className="text-paper tabular-nums">{result}</span>
            </p>
          ) : null}
          <TonguesDesk expr={expr} angle={angle} />
        </div>
      ) : null}
      {desk === "graph" ? <GraphDesk angle={angle} vars={vars} ans={ans} /> : null}
      {desk === "bits" ? <BitsDesk /> : null}
      {desk === "matrix" ? <MatrixDesk /> : null}
      {desk === "units" ? <UnitsDesk /> : null}
      {desk === "theory" ? <TheoryDesk /> : null}
      {desk === "cipher" ? <CipherDesk /> : null}
    </main>
  );
}

function Tape({ history, onPick }: { history: Hist[]; onPick: (expr: string) => void }) {
  if (history.length === 0) return null;
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs tracking-widest text-fog uppercase">Tape</p>
      <ul className="grid gap-2">
        {history.slice(0, 6).map((row, i) => (
          <li key={`${row.expr}-${i}`}>
            <button type="button" className="panel w-full px-3 py-3 text-left" onClick={() => onPick(row.expr)}>
              <span className="block truncate text-xs text-fog">{row.expr}</span>
              <span className="font-display text-2xl text-paper tabular-nums">{row.result}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PreviewRail({ expr, angle, onOpen }: { expr: string; angle: Angle; onOpen: () => void }) {
  const snippets = useMemo(() => {
    try {
      return emitAll(parseProgram(expr), angle);
    } catch {
      return null;
    }
  }, [expr, angle]);

  const picks = snippets?.filter((s) => ["javascript", "python", "rust", "sql"].includes(s.id)) ?? [];

  return (
    <aside className="hidden min-w-0 lg:block">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs tracking-widest text-fog uppercase">Tongues</p>
        <button type="button" className="text-sm text-amber" onClick={onOpen}>
          All 30
        </button>
      </div>
      {picks.length === 0 ? (
        <p className="text-sm text-fog">Fix the formula to see it in other languages.</p>
      ) : (
        <div className="grid gap-3">
          {picks.map((s) => (
            <article key={s.id}>
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-sm text-paper">{s.name}</p>
                <CopyButton text={s.code} />
              </div>
              <pre className="snippet max-h-72 text-xs text-paper">{s.code}</pre>
            </article>
          ))}
        </div>
      )}
    </aside>
  );
}
