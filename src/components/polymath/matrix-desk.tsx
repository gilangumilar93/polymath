import { useState } from "react";
import { add, determinant, identity, invert, mul, sub, trace, transpose, type Matrix } from "@/lib/polymath/matrix";
import { formatNum } from "@/lib/polymath/format";
import { SectionTitle } from "./ui";

export function MatrixDesk() {
  const [n, setN] = useState(2);
  const [a, setA] = useState<string[][]>([
    ["1", "2"],
    ["3", "4"],
  ]);
  const [b, setB] = useState<string[][]>([
    ["5", "6"],
    ["7", "8"],
  ]);
  const [out, setOut] = useState<Matrix | null>(null);
  const [scalar, setScalar] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function resize(next: number) {
    setN(next);
    setA(identity(next).map((row) => row.map(String)));
    setB(identity(next).map((row) => row.map(String)));
    setOut(null);
    setScalar(null);
    setError(null);
  }

  function read(cells: string[][]): Matrix {
    return cells.map((row) =>
      row.map((cell) => {
        const v = Number(cell);
        if (!Number.isFinite(v)) throw new Error("Every cell needs a finite number");
        return v;
      }),
    );
  }

  function run(op: string) {
    try {
      const A = read(a);
      const B = read(b);
      setError(null);
      setScalar(null);
      setOut(null);
      if (op === "A+B") setOut(add(A, B));
      else if (op === "A−B") setOut(sub(A, B));
      else if (op === "A×B") setOut(mul(A, B));
      else if (op === "Aᵀ") setOut(transpose(A));
      else if (op === "det") setScalar(formatNum(determinant(A)));
      else if (op === "tr") setScalar(formatNum(trace(A)));
      else if (op === "inv") setOut(invert(A));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Matrix error");
      setOut(null);
      setScalar(null);
    }
  }

  return (
    <section>
      <SectionTitle kicker="Linear" title="Two square matrices." />
      <div className="mb-3 flex gap-2">
        {[2, 3, 4].map((size) => (
          <button key={size} type="button" className="chip" data-on={n === size} onClick={() => resize(size)}>
            {size}×{size}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Grid label="A" cells={a} onChange={setA} />
        <Grid label="B" cells={b} onChange={setB} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {["A+B", "A−B", "A×B", "Aᵀ", "det", "tr", "inv"].map((op) => (
          <button key={op} type="button" className="chip" onClick={() => run(op)}>
            {op}
          </button>
        ))}
      </div>
      {error ? <p className="mt-3 text-sm text-amber">{error}</p> : null}
      {scalar !== null ? (
        <p className="font-display mt-4 text-5xl text-paper tabular-nums">{scalar}</p>
      ) : null}
      {out ? (
        <div className="readout mt-4 p-4">
          <p className="quiet mb-2 text-xs tracking-widest uppercase">Result</p>
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${out.length}, minmax(0, 1fr))` }}>
            {out.flatMap((row, i) =>
              row.map((cell, j) => (
                <p key={`${i}-${j}`} className="font-mono text-sm tabular-nums">
                  {formatNum(cell)}
                </p>
              )),
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Grid({
  label,
  cells,
  onChange,
}: {
  label: string;
  cells: string[][];
  onChange: (next: string[][]) => void;
}) {
  return (
    <div className="panel p-3">
      <p className="mb-2 text-xs tracking-widest text-fog uppercase">{label}</p>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((row, i) =>
          row.map((cell, j) => (
            <input
              key={`${i}-${j}`}
              className="field px-2 text-center font-mono"
              value={cell}
              inputMode="decimal"
              aria-label={`${label} row ${i + 1} column ${j + 1}`}
              onChange={(e) => {
                const next = cells.map((r) => r.slice());
                next[i][j] = e.target.value;
                onChange(next);
              }}
            />
          )),
        )}
      </div>
    </div>
  );
}
