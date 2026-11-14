import { useMemo, useState } from "react";
import { divisorCount, factorize, isPrime64, modPowPublic, totient } from "@/lib/polymath/integer";
import { SectionTitle } from "./ui";

export function TheoryDesk() {
  const [text, setText] = useState("600851475143");
  const [a, setA] = useState("7");
  const [b, setB] = useState("128");
  const [m, setM] = useState("13");
  const [modOut, setModOut] = useState<string | null>(null);
  const [modErr, setModErr] = useState<string | null>(null);

  const report = useMemo(() => {
    if (text.replace("-", "").length > 18) {
      return { ok: false as const, error: "Keep n to 18 digits on this desk" };
    }
    return analyze(text);
  }, [text]);

  return (
    <section>
      <SectionTitle kicker="Number theory" title="Primes, factors, residues." />
      <p className="mb-4 text-sm text-fog text-pretty">
        Miller–Rabin is deterministic below 2⁶⁴. Larger integers are factored best-effort with Pollard Rho. Nothing here
        attacks a key or a password.
      </p>
      <label className="mb-3 block">
        <span className="mb-1 block text-xs text-fog">Integer n</span>
        <input
          className="field font-mono"
          value={text}
          inputMode="numeric"
          onChange={(e) => setText(e.target.value.replace(/[^\d-]/g, ""))}
        />
      </label>
      {report.ok ? (
        <div className="panel grid gap-3 p-4 text-sm">
          <Fact k="Prime" v={report.prime ? "yes" : "no"} />
          <Fact k="Factors" v={report.factors} />
          <Fact k="φ(n)" v={report.phi} />
          <Fact k="Divisors" v={report.divisors} />
          <Fact k="Bits" v={report.bits} />
        </div>
      ) : (
        <p className="text-sm text-amber">{report.error}</p>
      )}
      <div className="panel mt-4 p-4">
        <p className="mb-2 text-xs tracking-widest text-fog uppercase">Modular power</p>
        <div className="grid grid-cols-3 gap-2">
          <input className="field font-mono" aria-label="Base" value={a} onChange={(e) => setA(e.target.value)} />
          <input className="field font-mono" aria-label="Exponent" value={b} onChange={(e) => setB(e.target.value)} />
          <input className="field font-mono" aria-label="Modulus" value={m} onChange={(e) => setM(e.target.value)} />
        </div>
        <button
          type="button"
          className="chip mt-3"
          onClick={() => {
            try {
              const out = modPowPublic(BigInt(a), BigInt(b), BigInt(m));
              setModOut(out.toString());
              setModErr(null);
            } catch (error) {
              setModOut(null);
              setModErr(error instanceof Error ? error.message : "Could not compute");
            }
          }}
        >
          a^b mod m
        </button>
        {modOut ? <p className="font-display mt-3 text-4xl break-all text-paper">{modOut}</p> : null}
        {modErr ? <p className="mt-2 text-sm text-amber">{modErr}</p> : null}
      </div>
    </section>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <p>
      <span className="block text-xs tracking-widest text-fog uppercase">{k}</span>
      <span className="text-paper break-all">{v}</span>
    </p>
  );
}

function analyze(text: string):
  | { ok: true; prime: boolean; factors: string; phi: string; divisors: string; bits: string }
  | { ok: false; error: string } {
  const t = text.trim();
  if (!/^-?\d+$/.test(t)) return { ok: false, error: "Enter an integer" };
  let n: bigint;
  try {
    n = BigInt(t);
  } catch {
    return { ok: false, error: "That integer is too large to read" };
  }
  if (n < 0n) n = -n;
  if (n > 10n ** 48n) return { ok: false, error: "Too large to factor here" };
  try {
    const factors = n < 2n ? [] : factorize(n);
    const prime = n >= 2n && isPrime64(n);
    return {
      ok: true,
      prime,
      factors: factors.length ? factors.map(String).join(" × ") : n === 1n ? "—" : n.toString(),
      phi: totient(n < 1n ? 0n : n, factors).toString(),
      divisors: n === 0n ? "—" : divisorCount(factors).toString(),
      bits: n === 0n ? "0" : n.toString(2).length.toString(),
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not factor" };
  }
}
