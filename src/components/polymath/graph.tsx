import { useEffect, useRef, useState } from "react";
import { errorMessage, execute, parseProgram, type Angle, type Scope, type Stmt } from "@/lib/polymath/engine";
import { formatNum } from "@/lib/polymath/format";
import { SectionTitle } from "./ui";

type Plot = { id: string; expr: string };
type PlotSeries = { id: string; xs: number[]; ys: number[] };
type Trace = { x: number; values: { id: string; y: number }[] };

const SAMPLE_COUNT = 280;
const MAX_PLOTS = 5;
const PLOT_COLORS = ["--color-amber", "--color-ink", "--color-fog"];
const LINE_DASHES: number[][] = [[], [8, 4], [2, 3], [8, 3, 2, 3], [1, 3]];
const LINE_STYLES = ["solid", "dashed", "dotted", "dashed", "dotted"] as const;
const START_EXPR = "sin(x) * exp(-x / 6)";

export function GraphDesk({
  angle,
  vars,
  ans,
}: {
  angle: Angle;
  vars: Record<string, number>;
  ans: number;
}) {
  const [plots, setPlots] = useState<Plot[]>([{ id: "plot-start", expr: START_EXPR }]);
  const [xMin, setXMin] = useState(-8);
  const [xMax, setXMax] = useState(8);
  const [err, setErr] = useState<string | null>(null);
  const [plotErrors, setPlotErrors] = useState<Record<string, string>>({});
  const [hover, setHover] = useState<Trace | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; min: number; max: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const xs = Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) =>
      xMin + ((xMax - xMin) * index) / SAMPLE_COUNT,
    );
    const series: PlotSeries[] = [];
    const nextErrors: Record<string, string> = {};

    for (const plot of plots) {
      let program: Stmt[];
      try {
        program = parseProgram(plot.expr);
      } catch (error) {
        nextErrors[plot.id] = errorMessage(error);
        continue;
      }
      const ys = xs.map((x) => {
        try {
          const scope: Scope = { angle, ans, vars: { ...vars, x } };
          return execute(program, scope).value;
        } catch {
          return Number.NaN;
        }
      });
      if (!ys.some(Number.isFinite)) {
        nextErrors[plot.id] = "No finite values in this window.";
        continue;
      }
      series.push({ id: plot.id, xs, ys });
    }

    setPlotErrors(nextErrors);
    if (series.length === 0) {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--color-paper").trim();
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      setErr("Enter at least one valid expression with finite values in this window.");
      setHover(null);
      return;
    }
    setErr(null);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const styles = getComputedStyle(document.documentElement);
      const paper = styles.getPropertyValue("--color-paper").trim();
      const ink = styles.getPropertyValue("--color-ink").trim();
      const amber = styles.getPropertyValue("--color-amber").trim();
      const fog = styles.getPropertyValue("--color-fog").trim();
      const colors = [amber, ink, fog];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = rect.width;
      const h = rect.height;
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);

      const finite = series.flatMap((line) => line.ys.filter(Number.isFinite));
      let yMin = Math.min(...finite);
      let yMax = Math.max(...finite);
      if (yMin === yMax) {
        yMin -= 1;
        yMax += 1;
      }
      const pad = (yMax - yMin) * 0.08;
      yMin -= pad;
      yMax += pad;
      const X = (x: number) => ((x - xMin) / (xMax - xMin)) * w;
      const Y = (y: number) => h - ((y - yMin) / (yMax - yMin)) * h;

      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.18;
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (yMin < 0 && yMax > 0) {
        ctx.moveTo(0, Y(0));
        ctx.lineTo(w, Y(0));
      }
      if (xMin < 0 && xMax > 0) {
        ctx.moveTo(X(0), 0);
        ctx.lineTo(X(0), h);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      series.forEach((line, index) => {
        ctx.strokeStyle = colors[index % colors.length] || amber;
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.setLineDash(LINE_DASHES[index % LINE_DASHES.length]);
        ctx.beginPath();
        let pen = false;
        line.ys.forEach((y, pointIndex) => {
          if (!Number.isFinite(y)) {
            pen = false;
            return;
          }
          const px = X(line.xs[pointIndex]);
          const py = Y(y);
          if (!pen) {
            ctx.moveTo(px, py);
            pen = true;
          } else {
            ctx.lineTo(px, py);
          }
        });
        ctx.stroke();
      });
      ctx.setLineDash([]);
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(canvas);
    return () => obs.disconnect();
  }, [plots, xMin, xMax, angle, vars, ans]);

  function addPlot() {
    const defaults = ["cos(x)", "x", "x / 2", "sqrt(abs(x))"];
    setPlots((current) => {
      if (current.length >= MAX_PLOTS) return current;
      const expr = defaults.find((candidate) => !current.some((plot) => plot.expr === candidate)) ?? "sin(x)";
      const id = `plot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      return [...current, { id, expr }];
    });
  }

  function updatePlot(id: string, expr: string) {
    setPlots((current) => current.map((plot) => (plot.id === id ? { ...plot, expr } : plot)));
  }

  function removePlot(id: string) {
    setPlots((current) => (current.length > 1 ? current.filter((plot) => plot.id !== id) : current));
    setHover(null);
  }

  function zoom(factor: number) {
    const mid = (xMin + xMax) / 2;
    const half = ((xMax - xMin) / 2) * factor;
    setXMin(mid - half);
    setXMax(mid + half);
  }

  function traceAt(x: number): Trace | null {
    const values: Trace["values"] = [];
    for (const plot of plots) {
      try {
        const y = execute(parseProgram(plot.expr), { angle, ans, vars: { ...vars, x } }).value;
        if (Number.isFinite(y)) values.push({ id: plot.id, y });
      } catch {
        /* Skip invalid series while tracing the valid ones. */
      }
    }
    return values.length ? { x, values } : null;
  }

  return (
    <section>
      <SectionTitle kicker="f of x" title="Graph the formula." />
      <p className="mb-3 text-sm text-fog">Overlay up to five expressions. Line patterns distinguish the series.</p>
      <div className="mb-3 grid gap-3">
        {plots.map((plot, index) => (
          <div key={plot.id}>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs text-fog" htmlFor={`plot-${plot.id}`}>
                Expression {index + 1} · angle {angle}
              </label>
              {plots.length > 1 ? (
                <button
                  type="button"
                  className="text-xs text-fog underline underline-offset-4"
                  aria-label={`Remove expression ${index + 1}`}
                  onClick={() => removePlot(plot.id)}
                >
                  Remove
                </button>
              ) : null}
            </div>
            <input
              id={`plot-${plot.id}`}
              className="field font-mono"
              value={plot.expr}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(event) => updatePlot(plot.id, event.target.value)}
              aria-label={`Plot expression ${index + 1}`}
            />
            {plotErrors[plot.id] ? <p className="mt-1 text-xs text-amber">{plotErrors[plot.id]}</p> : null}
          </div>
        ))}
        <button
          type="button"
          className="chip w-fit disabled:opacity-50"
          onClick={addPlot}
          disabled={plots.length >= MAX_PLOTS}
        >
          Add expression
        </button>
      </div>

      <div className="readout overflow-hidden p-3">
        <canvas
          ref={canvasRef}
          className="h-64 w-full touch-none rounded-2xl"
          role="img"
          aria-label={`Graph of ${plots.map((plot) => plot.expr).join("; ")}`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, min: xMin, max: xMax };
          }}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const t = (event.clientX - rect.left) / rect.width;
            const x = xMin + t * (xMax - xMin);
            setHover(traceAt(x));
            if (!drag.current) return;
            const dx = event.clientX - drag.current.x;
            const span = drag.current.max - drag.current.min;
            const shift = (-dx / rect.width) * span;
            setXMin(drag.current.min + shift);
            setXMax(drag.current.max + shift);
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        />
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
          <p className="quiet tabular-nums">
            {hover
              ? `x ${formatNum(hover.x)} · ${hover.values
                  .map((value) => `#${plots.findIndex((plot) => plot.id === value.id) + 1} ${formatNum(value.y)}`)
                  .join(" · ")}`
              : "Drag to pan. Trace with a finger."}
          </p>
          <p className="quiet tabular-nums">
            {formatNum(xMin)} … {formatNum(xMax)}
          </p>
        </div>
      </div>
      {err ? <p className="mt-2 text-sm text-amber">{err}</p> : null}
      <div className="mt-3 grid gap-1 sm:grid-cols-2">
        {plots.map((plot, index) => {
          const trace = hover?.values.find((value) => value.id === plot.id);
          const token = PLOT_COLORS[index % PLOT_COLORS.length];
          return (
            <div key={plot.id} className="flex min-w-0 items-center gap-2 text-xs text-fog" title={plot.expr}>
              <span aria-hidden="true" className="inline-flex w-8 shrink-0 rounded bg-paper px-1 py-2">
                <span
                  className="w-full border-t-2"
                  style={{
                    borderTopColor: `var(${token})`,
                    borderTopStyle: LINE_STYLES[index % LINE_STYLES.length],
                  }}
                />
              </span>
              <p className="min-w-0 truncate">
                <span className="text-paper">{index + 1}.</span> {plot.expr}
                {trace ? <span className="tabular-nums"> · y {formatNum(trace.y)}</span> : null}
                {plotErrors[plot.id] ? <span className="text-amber"> · {plotErrors[plot.id]}</span> : null}
              </p>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="chip" onClick={() => zoom(0.6)}>
          Zoom in
        </button>
        <button type="button" className="chip" onClick={() => zoom(1.6)}>
          Zoom out
        </button>
        <button
          type="button"
          className="chip"
          onClick={() => {
            setXMin(-8);
            setXMax(8);
          }}
        >
          Reset
        </button>
      </div>
    </section>
  );
}
