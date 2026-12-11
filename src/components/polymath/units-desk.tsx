import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CATEGORIES,
  convert,
  unitsFor,
  type Category,
  type CustomUnit,
  type CustomUnitMap,
  type Unit,
} from "@/lib/polymath/units";
import { formatNum } from "@/lib/polymath/format";
import { SectionTitle } from "./ui";

const CUSTOM_STORE = "polymath.custom-units.v1";
const BASE_LABEL: Record<Category, string> = {
  length: "metres",
  mass: "kilograms",
  time: "seconds",
  temperature: "kelvin",
  area: "square metres",
  volume: "cubic metres",
  speed: "metres per second",
  data: "bytes",
  energy: "joules",
  pressure: "pascals",
  angle: "degrees",
};

export function UnitsDesk() {
  const [cat, setCat] = useState<Category>("length");
  const [iec, setIec] = useState(false);
  const [amount, setAmount] = useState("1");
  const [from, setFrom] = useState("m");
  const [to, setTo] = useState("ft");
  const [customUnits, setCustomUnits] = useState<CustomUnitMap>({});
  const [customReady, setCustomReady] = useState(false);
  const [unitName, setUnitName] = useState("");
  const [unitScale, setUnitScale] = useState("1");
  const [unitOffset, setUnitOffset] = useState("0");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_STORE);
      if (raw) setCustomUnits(sanitizeCustomUnits(JSON.parse(raw)));
    } catch {
      /* Keep the built-in unit list if saved data is unreadable. */
    }
    setCustomReady(true);
  }, []);

  useEffect(() => {
    if (!customReady) return;
    try {
      localStorage.setItem(CUSTOM_STORE, JSON.stringify(customUnits));
    } catch {
      setFormError("Custom units could not be saved in this browser.");
    }
  }, [customReady, customUnits]);

  const units = useMemo(() => unitsFor(cat, iec, customUnits), [cat, iec, customUnits]);
  const builtIns = useMemo(() => unitsFor(cat, iec), [cat, iec]);
  const ownUnits = customUnits[cat] ?? [];

  function pick(next: Category) {
    const list = unitsFor(next, iec, customUnits);
    setCat(next);
    setFrom(list[0]?.id ?? "");
    setTo(list[1]?.id ?? list[0]?.id ?? "");
    setFormError(null);
  }

  function switchData(next: boolean) {
    setIec(next);
    const list = unitsFor("data", next, customUnits);
    setFrom(list[0]?.id ?? "B");
    setTo(list[Math.min(2, list.length - 1)]?.id ?? "B");
  }

  function addCustomUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const label = unitName.trim();
    const scale = Number(unitScale);
    const offset = cat === "temperature" ? Number(unitOffset) : 0;
    if (!label) {
      setFormError("Enter a name for the custom unit.");
      return;
    }
    if (!Number.isFinite(scale) || scale <= 0) {
      setFormError("The scale must be a positive finite number.");
      return;
    }
    if (!Number.isFinite(offset)) {
      setFormError("The offset must be a finite number.");
      return;
    }
    if (ownUnits.some((unit) => unit.label.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      setFormError("A custom unit with that name already exists in this category.");
      return;
    }
    if (
      builtIns.some(
        (unit) =>
          unit.id.toLocaleLowerCase() === label.toLocaleLowerCase() ||
          unit.label.toLocaleLowerCase() === label.toLocaleLowerCase(),
      )
    ) {
      setFormError("Choose a name that does not match a built-in unit.");
      return;
    }
    if (ownUnits.length >= 12) {
      setFormError("This category already has 12 custom units.");
      return;
    }

    const custom: CustomUnit = {
      id: `custom:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      label,
      scale,
      offset,
    };
    setCustomUnits((current) => ({ ...current, [cat]: [...(current[cat] ?? []), custom] }));
    setTo(custom.id);
    setUnitName("");
    setUnitScale("1");
    setUnitOffset("0");
    setFormError(null);
  }

  function removeCustomUnit(id: string) {
    const fallbackFrom = builtIns[0]?.id ?? "";
    const fallbackTo = builtIns[1]?.id ?? fallbackFrom;
    setCustomUnits((current) => ({
      ...current,
      [cat]: (current[cat] ?? []).filter((unit) => unit.id !== id),
    }));
    if (from === id) setFrom(fallbackFrom);
    if (to === id) setTo(fallbackTo);
  }

  const value = Number(amount);
  let result = "";
  let error: string | null = null;
  if (!Number.isFinite(value)) error = "Enter a finite amount";
  else {
    try {
      result = formatNum(convert(value, cat, from, to, iec, customUnits));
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
          <button type="button" className="chip" data-on={!iec} onClick={() => switchData(false)}>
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

      <div className="panel mt-4 p-4">
        <h3 className="font-display text-2xl text-paper">Custom units</h3>
        <p className="mb-3 text-sm text-fog">
          Add a unit for {CATEGORIES.find((item) => item.id === cat)?.label.toLowerCase()}. Saved in this browser.
        </p>
        <form className="grid gap-2 sm:grid-cols-2" onSubmit={addCustomUnit}>
          <label className="block">
            <span className="mb-1 block text-xs text-fog">Unit name</span>
            <input
              className="field"
              value={unitName}
              maxLength={50}
              placeholder="e.g. cubit"
              onChange={(e) => setUnitName(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-fog">Base units per unit</span>
            <input
              className="field font-mono"
              type="number"
              min="0"
              step="any"
              value={unitScale}
              onChange={(e) => setUnitScale(e.target.value)}
            />
          </label>
          {cat === "temperature" ? (
            <label className="block">
              <span className="mb-1 block text-xs text-fog">Offset to kelvin</span>
              <input
                className="field font-mono"
                type="number"
                step="any"
                value={unitOffset}
                onChange={(e) => setUnitOffset(e.target.value)}
              />
            </label>
          ) : null}
          <button type="submit" className="chip w-full sm:w-fit">
            Add custom unit
          </button>
        </form>
        <p className="mt-2 text-xs text-fog">
          {cat === "temperature"
            ? "Conversion rule: value × scale + offset = kelvin."
            : `1 unit = scale × ${BASE_LABEL[cat]}.`}
        </p>
        {formError ? <p className="mt-2 text-sm text-amber" role="status">{formError}</p> : null}
        {ownUnits.length > 0 ? (
          <ul className="mt-3 grid gap-2">
            {ownUnits.map((unit) => (
              <li key={unit.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-paper/10 pt-2">
                <span className="min-w-0 text-sm text-paper">
                  {unit.label} · {formatNum(unit.scale)} {BASE_LABEL[cat]}
                  {cat === "temperature" ? ` · offset ${formatNum(unit.offset ?? 0)} K` : ""}
                </span>
                <button
                  type="button"
                  className="chip"
                  aria-label={`Remove custom unit ${unit.label}`}
                  onClick={() => removeCustomUnit(unit.id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function sanitizeCustomUnits(value: unknown): CustomUnitMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const result: CustomUnitMap = {};
  for (const category of CATEGORIES) {
    const rows = source[category.id];
    if (!Array.isArray(rows)) continue;
    const valid: CustomUnit[] = [];
    const ids = new Set<string>();
    for (const item of rows) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const row = item as Record<string, unknown>;
      if (
        typeof row.id !== "string" ||
        !row.id.startsWith("custom:") ||
        typeof row.label !== "string" ||
        !row.label.trim() ||
        row.label.length > 50 ||
        typeof row.scale !== "number" ||
        !Number.isFinite(row.scale) ||
        row.scale <= 0 ||
        (row.offset !== undefined && (typeof row.offset !== "number" || !Number.isFinite(row.offset))) ||
        ids.has(row.id)
      ) {
        continue;
      }
      ids.add(row.id);
      valid.push({
        id: row.id,
        label: row.label,
        scale: row.scale,
        ...(typeof row.offset === "number" ? { offset: row.offset } : {}),
      });
    }
    if (valid.length) result[category.id] = valid.slice(0, 12);
  }
  return result;
}

function unitLabel(units: Unit[], id: string) {
  return units.find((unit) => unit.id === id)?.label ?? id;
}

function UnitSelect({
  label,
  value,
  units,
  onChange,
}: {
  label: string;
  value: string;
  units: Unit[];
  onChange: (id: string) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-fog">{label}</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {units.map((unit) => (
          <option key={unit.id} value={unit.id}>
            {unit.id.startsWith("custom:") ? `${unit.label} · custom` : `${unit.id} · ${unit.label}`}
          </option>
        ))}
      </select>
    </label>
  );
}
