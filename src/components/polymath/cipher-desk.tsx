import { useState } from "react";
import {
  b64ToUtf8,
  caesar,
  digest,
  fromMorse,
  hexToUtf8,
  htmlEscape,
  htmlUnescape,
  toMorse,
  utf8ToB64,
  utf8ToHex,
} from "@/lib/polymath/cipher";
import { CopyButton, SectionTitle } from "./ui";

export function CipherDesk() {
  const [text, setText] = useState("POLYMATH keeps the formula, not the network.");
  const [out, setOut] = useState("");
  const [shift, setShift] = useState(13);
  const [error, setError] = useState<string | null>(null);

  function go(fn: () => string) {
    try {
      setOut(fn());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not transform");
    }
  }

  async function hash(alg: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512") {
    try {
      setOut(await digest(alg, text));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Digest failed");
    }
  }

  return (
    <section>
      <SectionTitle kicker="Cipher bench" title="Encodings and digests." />
      <p className="mb-4 text-sm text-fog text-pretty">
        Base64, hex, URL, HTML, Caesar, Morse, and SHA. This desk does not scan a host, crack a hash, or run what you paste.
      </p>
      <label className="mb-3 block">
        <span className="mb-1 block text-xs text-fog">Input</span>
        <textarea
          className="field min-h-28 font-mono"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
        />
      </label>
      <p className="mb-2 text-xs tracking-widest text-fog uppercase">Text</p>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className="chip" onClick={() => go(() => utf8ToB64(text))}>
          Base64
        </button>
        <button type="button" className="chip" onClick={() => go(() => b64ToUtf8(text))}>
          From Base64
        </button>
        <button type="button" className="chip" onClick={() => go(() => utf8ToHex(text))}>
          Hex
        </button>
        <button type="button" className="chip" onClick={() => go(() => hexToUtf8(text))}>
          From hex
        </button>
        <button type="button" className="chip" onClick={() => go(() => encodeURIComponent(text))}>
          URL
        </button>
        <button type="button" className="chip" onClick={() => go(() => decodeURIComponent(text))}>
          From URL
        </button>
        <button type="button" className="chip" onClick={() => go(() => htmlEscape(text))}>
          HTML
        </button>
        <button type="button" className="chip" onClick={() => go(() => htmlUnescape(text))}>
          From HTML
        </button>
      </div>
      <p className="mb-2 text-xs tracking-widest text-fog uppercase">Classical</p>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" className="chip" onClick={() => go(() => caesar(text, shift))}>
          Caesar +{shift}
        </button>
        <button type="button" className="chip" onClick={() => go(() => caesar(text, -shift))}>
          Caesar −{shift}
        </button>
        <label className="chip gap-2">
          <span>shift</span>
          <input
            type="range"
            min={1}
            max={25}
            value={shift}
            aria-label="Caesar shift"
            onChange={(e) => setShift(Number(e.target.value))}
          />
        </label>
        <button type="button" className="chip" onClick={() => go(() => toMorse(text))}>
          Morse
        </button>
        <button type="button" className="chip" onClick={() => go(() => fromMorse(text))}>
          From Morse
        </button>
      </div>
      <p className="mb-2 text-xs tracking-widest text-fog uppercase">Digests</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {(["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const).map((alg) => (
          <button key={alg} type="button" className="chip" onClick={() => void hash(alg)}>
            {alg}
          </button>
        ))}
      </div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs tracking-widest text-fog uppercase">Output</p>
        <CopyButton text={out} />
      </div>
      <pre className="snippet min-h-24 text-sm break-all whitespace-pre-wrap text-paper">{out || "—"}</pre>
      {error ? <p className="mt-2 text-sm text-amber">{error}</p> : null}
    </section>
  );
}
