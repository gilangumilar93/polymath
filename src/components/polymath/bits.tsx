import { useMemo, useState } from "react";
import {
  formatRadix,
  groupHex,
  intToIpv4,
  ipv4ToInt,
  maskBits,
  parseRadix,
  rol,
  ror,
  signedBits,
} from "@/lib/polymath/integer";
import { SectionTitle } from "./ui";

const WIDTHS = [8, 16, 32, 64] as const;
const BASES = [
  { base: 16, label: "HEX" },
  { base: 10, label: "DEC" },
  { base: 8, label: "OCT" },
  { base: 2, label: "BIN" },
] as const;

export function BitsDesk() {
  const [bits, setBits] = useState<(typeof WIDTHS)[number]>(32);
  const [base, setBase] = useState(16);
  const [raw, setRaw] = useState("deadbeef");
  const [operand, setOperand] = useState("1");
  const [ip, setIp] = useState("192.168.0.1");
  const [note, setNote] = useState<string | null>(null);

  const value = useMemo(() => {
    const parsed = parseRadix(raw, base);
    if (parsed === null) return null;
    return maskBits(parsed, bits);
  }, [raw, base, bits]);

  function commit(next: bigint) {
    const masked = maskBits(next, bits);
    setRaw(formatRadix(masked, base));
    setNote(null);
  }

  function apply(op: string) {
    if (value === null) return;
    const b = parseRadix(operand, 10);
    if (b === null) {
      setNote("Operand must be a decimal integer");
      return;
    }
    const w = BigInt(bits);
    const m = (1n << w) - 1n;
    const a = value & m;
    let out = a;
    if (op === "AND") out = a & maskBits(b, bits);
    if (op === "OR") out = a | maskBits(b, bits);
    if (op === "XOR") out = a ^ maskBits(b, bits);
    if (op === "NOT") out = maskBits(~a, bits);
    if (op === "SHL") out = maskBits(a << b, bits);
    if (op === "SHR") out = a >> b;
    if (op === "ROL") out = rol(a, b, bits);
    if (op === "ROR") out = ror(a, b, bits);
    commit(out);
  }

  function toggleBit(index: number) {
    if (value === null) return;
    commit(value ^ (1n << BigInt(index)));
  }

  const signed = value === null ? null : signedBits(value, bits);
  const ascii =
    value !== null && bits === 8 && value >= 32n && value <= 126n ? String.fromCharCode(Number(value)) : null;

  return (
    <section>
      <SectionTitle kicker="Register" title="A 64-bit word, not a port scan." />
      <p className="mb-4 text-sm text-fog text-pretty">
        Bases, masks, rotates, and an IPv4 integer. The bench’s bitwise operators stay 32-bit signed; this desk is the wide
        register.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {WIDTHS.map((w) => (
          <button
            key={w}
            type="button"
            className="chip"
            data-on={bits === w}
            onClick={() => {
              setBits(w);
              const parsed = parseRadix(raw, base);
              if (parsed !== null) setRaw(formatRadix(maskBits(parsed, w), base));
            }}
          >
            {w}-bit
          </button>
        ))}
      </div>
      <div className="mb-3 flex gap-2">
        {BASES.map((b) => (
          <button
            key={b.base}
            type="button"
            className="chip"
            data-on={base === b.base}
            onClick={() => {
              if (value !== null) setRaw(formatRadix(value, b.base));
              setBase(b.base);
            }}
          >
            {b.label}
          </button>
        ))}
      </div>
      <input
        className="field mb-3 font-mono"
        value={raw}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label="Register value"
        onChange={(e) => {
          setRaw(e.target.value);
          setNote(null);
        }}
      />
      {value === null ? (
        <p className="mb-3 text-sm text-amber">Digits don’t match this base.</p>
      ) : (
        <div className="panel mb-3 grid gap-2 p-4 text-sm tabular-nums">
          <Row k="HEX" v={groupHex(formatRadix(value, 16))} />
          <Row k="DEC" v={formatRadix(value, 10)} />
          <Row k="OCT" v={formatRadix(value, 8)} />
          <Row k="BIN" v={formatRadix(value, 2).replace(/(.{8})(?=.)/g, "$1 ")} />
          <Row k="SIGNED" v={signed === null ? "—" : signed.toString()} />
          {ascii ? <Row k="ASCII" v={ascii} /> : null}
        </div>
      )}
      <div className="scroll-x mb-3 pb-1">
        <div className="flex w-max gap-1">
          {Array.from({ length: bits }, (_, i) => bits - 1 - i).map((bit) => {
            const on = value !== null && ((value >> BigInt(bit)) & 1n) === 1n;
            return (
              <button
                key={bit}
                type="button"
                aria-label={`Bit ${bit} ${on ? "set" : "clear"}`}
                aria-pressed={on}
                onClick={() => toggleBit(bit)}
                className="bit tabular-nums"
                data-on={on}
              >
                {bit}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mb-3 grid grid-cols-[1fr_auto] gap-2">
        <input
          className="field font-mono"
          value={operand}
          inputMode="numeric"
          aria-label="Second operand, decimal"
          onChange={(e) => setOperand(e.target.value)}
        />
        <span className="self-center text-xs text-fog">operand</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {["AND", "OR", "XOR", "NOT", "SHL", "SHR", "ROL", "ROR"].map((op) => (
          <button key={op} type="button" className="chip" onClick={() => apply(op)}>
            {op}
          </button>
        ))}
      </div>
      {note ? <p className="mt-2 text-sm text-amber">{note}</p> : null}
      <div className="panel mt-4 p-4">
        <p className="mb-2 text-xs tracking-widest text-fog uppercase">IPv4</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className="field font-mono"
            value={ip}
            aria-label="IPv4 address"
            onChange={(e) => setIp(e.target.value)}
          />
          <button
            type="button"
            className="chip"
            onClick={() => {
              try {
                const n = ipv4ToInt(ip);
                setBits(32);
                setBase(10);
                setRaw(n.toString());
                setNote(null);
              } catch (error) {
                setNote(error instanceof Error ? error.message : "Bad address");
              }
            }}
          >
            To integer
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => {
              if (value === null) return;
              setIp(intToIpv4(value));
            }}
          >
            From register
          </button>
        </div>
      </div>
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <p className="flex gap-3">
      <span className="w-16 shrink-0 text-fog">{k}</span>
      <span className="min-w-0 break-all text-paper">{v}</span>
    </p>
  );
}
