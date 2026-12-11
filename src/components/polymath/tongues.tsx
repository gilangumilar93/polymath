import { useMemo, useState } from "react";
import { emitAll } from "@/lib/polymath/emit";
import { errorMessage, parseProgram, type Angle } from "@/lib/polymath/engine";
import { CopyButton, SectionTitle } from "./ui";

export function TonguesDesk({
  expr,
  angle,
  ans,
  vars,
  result,
}: {
  expr: string;
  angle: Angle;
  ans: number;
  vars: Record<string, number>;
  result: string | null;
}) {
  const [family, setFamily] = useState("All");
  const [active, setActive] = useState("javascript");
  const [actionMessage, setActionMessage] = useState("");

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

  async function shareFormula() {
    const url = new URL(window.location.href);
    url.searchParams.set("expr", expr);
    url.searchParams.set("angle", angle);
    url.searchParams.set("ans", String(ans));
    url.searchParams.set("vars", JSON.stringify(vars));
    if (url.href.length > 8000) {
      setActionMessage("This share link is too long. Export the formula and code instead.");
      return;
    }
    const shareData = {
      title: "POLYMATH calculation",
      text: `${expr}\nAngle mode ${angle}`,
      url: url.href,
    };
    try {
      const shareNavigator = navigator as Navigator & {
        share?: (data: { title: string; text: string; url: string }) => Promise<void>;
      };
      if (shareNavigator.share) {
        await shareNavigator.share(shareData);
        setActionMessage("Share sheet opened.");
      } else {
        await navigator.clipboard.writeText(url.href);
        setActionMessage("Share link copied.");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(url.href);
        setActionMessage("Share link copied.");
      } catch {
        setActionMessage("Could not share. Check browser sharing or clipboard access.");
      }
    }
  }

  function exportFormula() {
    if (!parsed.ok) return;
    const variableLines = Object.entries(vars).map(([name, value]) => `- ${name} = ${value}`);
    const code = snippets
      .map((snippet) => `## ${snippet.name}\n\n\`\`\`${snippet.id === "assembly" ? "text" : snippet.id}\n${snippet.code}\n\`\`\``)
      .join("\n\n");
    const content = [
      "# POLYMATH calculation",
      "",
      `Formula: \`${expr.trim()}\``,
      `Angle mode: ${angle}`,
      `Result: ${result ?? "Not evaluated"}`,
      `ans input: ${ans}`,
      "",
      "## Variable values",
      ...(variableLines.length ? variableLines : ["- None"]),
      "",
      `## Generated code (${snippets.length} snippets)`,
      "",
      code,
    ].join("\n");
    const slug = expr
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "calculation";
    const blobUrl = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `polymath-${slug}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    setActionMessage("Markdown export downloaded.");
  }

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
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button type="button" className="chip" onClick={() => void shareFormula()}>
              Share calculation
            </button>
            <button type="button" className="chip" onClick={exportFormula}>
              Export formula + code
            </button>
            <span className="text-xs text-fog">Share links include angle, answer, and variable values.</span>
            {actionMessage ? <span className="text-xs text-amber" role="status">{actionMessage}</span> : null}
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
