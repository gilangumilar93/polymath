import { useMemo, useState } from "react";
import { emitAll } from "@/lib/polymath/emit";
import { errorMessage, parseProgram, type Angle } from "@/lib/polymath/engine";
import { CopyButton, SectionTitle } from "./ui";

export function TonguesDesk({ expr, angle }: { expr: string; angle: Angle }) {
  const [family, setFamily] = useState("All");
  const [active, setActive] = useState("javascript");

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, program: parseProgram(expr) };
    } catch (err) {
      return { ok: false as const, error: errorMessage(err) };
    }
  }, [expr]);

  const snippets = useMemo(() => (parsed.ok ? emitAll(parsed.program, angle) : []), [parsed, angle]);
  const families = ["All", ...new Set(snippets.map((s) => s.family))];
  const visible = snippets.filter((s) => family === "All" || s.family === family);
  const current = snippets.find((s) => s.id === active) ?? visible[0];

  return (
    <section>
      <SectionTitle kicker="Thirty languages" title="The same formula, rewritten." />
      <p className="mb-4 max-w-prose text-sm text-fog text-pretty">
        The bench evaluates it. These are equivalent forms you can copy — a readable lowering, not a certified compiler for
        every edge.
      </p>
      {!parsed.ok ? (
        <p className="panel p-4 text-sm text-amber">{parsed.error}</p>
      ) : (
        <>
          <div className="scroll-x mb-3 flex gap-2 pb-1">
            {families.map((name) => (
              <button
                key={name}
                type="button"
                className="chip"
                data-on={family === name}
                onClick={() => setFamily(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <div className="scroll-x flex gap-2 lg:block lg:max-h-[32rem] lg:overflow-y-auto lg:overflow-x-hidden">
              {visible.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  data-on={current?.id === s.id}
                  className="chip mb-0 lg:mb-2 lg:w-full lg:justify-start"
                  onClick={() => setActive(s.id)}
                >
                  {s.name}
                </button>
              ))}
            </div>
            {current ? (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm text-paper">
                    {current.name}
                    <span className="text-fog"> · {current.family}</span>
                  </p>
                  <CopyButton text={current.code} />
                </div>
                <pre className="snippet text-sm text-paper">{current.code}</pre>
              </div>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
