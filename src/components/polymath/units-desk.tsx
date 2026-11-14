import { useMemo, useState } from "react";
import { CATEGORIES, convert, unitsFor, type Category } from "@/lib/polymath/units";
import { formatNum } from "@/lib/polymath/format";
import { SectionTitle } from "./ui";

export function UnitsDesk() {
  const [cat, setCat] = useState<Category>("length");
  const [iec, setIec] = useState(false);
  const [amount, setAmount] = useState("1");
  const [from, setFrom] = useState("m");
  const [to, setTo] = useState("ft");

  const units = useMemo(() => unitsFor(cat, iec), [cat, iec]);

  function pick(next: Category) {
    const list = unitsFor(next, iec);
    setCat(next);
    setFrom(list[0]?.id ?? "");
    setTo(list[1]?.id ?? list[0]?.id ?? "");
  }

  const value = Number(amount);
  let result = "";
  let error: string | null = null;
  if (!Number.isFinite(value)) error = "Enter a finite amount";
  else {
    try {
      result = formatNum(convert(value, cat, from, to, iec));
    } catch (err) {
      error = err instanceof Error ? err.message : "Could not convert";
    }
  }

  return (
    <section>
      <SectionTitle kicker="Measure" title="Convert without a search." />
      <div className="scroll-x mb-3 flex gap-2 pb-1">
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" className="chip" data-on={cat === c.id} onClick={() => pick(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      {cat === "data" ? (
        <div className="mb-3 flex gap-2">
          <button type="button" className="chip" data-on={!iec} onClick={() => setIec(false)}>
            SI · 1000
          </button>
          <button type="button" className="chip" data-on={iec} onClick={() => switchData(true)}>
            IEC · 1024
          </button>
        </div>
      ) : null}
      <label className="mb-3 block">
        <span className="mb-1 block text-xs text-fog">Amount</span>
        <input
          className="field font-mono"
          value={amount}
          inputMode="decimal"
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <UnitSelect label="From" value={from} units={units} onChange={setFrom} />
        <button
          type="button"
          className="chip mb-0"
          aria-label="Swap units"
          onClick={() => {
            setFrom(to);
            setTo(from);
          }}
        >
          Swap
        </button>
        <UnitSelect label="To" value={to} units={units} onChange={setTo} />
      </div>
      <div className="readout mt-4 p-5">
        <p className="quiet text-xs tracking-widest uppercase">Result</p>
        <p className="font-display mt-2 text-5xl leading-none tabular-nums">{error ? "—" : result}</p>
        {error ? <p className="mt-2 text-sm">{error}</p> : <p className="quiet mt-2 text-sm">{unitLabel(units, to)}</p>}
      </div>
    </section>
  );

  function switchData(next: boolean) {
    setIec(next);
    const list = unitsFor("data", next);
    setFrom(list[0]?.id ?? "B");
    setTo(list[Math.min(2, list.length - 1)]?.id ?? "B");
  }
}

function unitLabel(units: { id: string; label: string }[], id: string) {
  return units.find((u) => u.id === id)?.label ?? id;
}

function UnitSelect({
  label,
  value,
  units,
  onChange,
}: {
  label: string;
  value: string;
  units: { id: string; label: string }[];
  onChange: (id: string) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-fog">{label}</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {u.id} · {u.label}
          </option>
        ))}
      </select>
    </label>
  );
}
