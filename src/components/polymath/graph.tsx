import { useEffect, useRef, useState } from "react";
import { errorMessage, execute, parseProgram, type Angle, type Scope, type Stmt } from "@/lib/polymath/engine";
import { formatNum } from "@/lib/polymath/format";
import { SectionTitle } from "./ui";

export function GraphDesk({
  angle,
  vars,
  ans,
}: {
  angle: Angle;
  vars: Record<string, number>;
  ans: number;
}) {
  const [src, setSrc] = useState("sin(x) * exp(-x / 6)");
  const [xMin, setXMin] = useState(-8);
  const [xMax, setXMax] = useState(8);
  const [err, setErr] = useState<string | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; min: number; max: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let program: Stmt[];
    try {
      program = parseProgram(src);
    } catch (error) {
      setErr(errorMessage(error));
      return;
    }

    const n = 280;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= n; i++) {
      const x = xMin + ((xMax - xMin) * i) / n;
      xs.push(x);
      try {
        const scope: Scope = { angle, ans, vars: { ...vars, x } };
        ys.push(execute(program, scope).value);
      } catch {
        ys.push(Number.NaN);
      }
    }
    const finite = ys.filter((y) => Number.isFinite(y));
    if (finite.length === 0) {
      setErr("No finite values in this window");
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
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = rect.width;
      const h = rect.height;
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);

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
      ctx.strokeStyle = amber;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      let pen = false;
      ys.forEach((y, i) => {
        if (!Number.isFinite(y)) {
          pen = false;
          return;
        }
        const px = X(xs[i]);
        const py = Y(y);
        if (!pen) {
          ctx.moveTo(px, py);
          pen = true;
        } else ctx.lineTo(px, py);
      });
      ctx.stroke();
    };

    draw();
    const obs = new ResizeObserver(draw);
    obs.observe(canvas);
    return () => obs.disconnect();
  }, [src, xMin, xMax, angle, vars, ans]);

  function zoom(factor: number) {
    const mid = (xMin + xMax) / 2;
    const half = ((xMax - xMin) / 2) * factor;
    setXMin(mid - half);
    setXMax(mid + half);
  }

  return (
    <section>
      <SectionTitle kicker="f of x" title="Graph the formula." />
      <label className="mb-3 block">
        <span className="mb-1 block text-xs text-fog">Expression in x · angle {angle}</span>
        <input
          className="field font-mono"
          value={src}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          onChange={(e) => setSrc(e.target.value)}
          aria-label="Plot expression"
        />
      </label>
      <div className="readout overflow-hidden p-3">
        <canvas
          ref={canvasRef}
          className="h-64 w-full touch-none rounded-2xl"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, min: xMin, max: xMax };
          }}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const t = (e.clientX - rect.left) / rect.width;
            const x = xMin + t * (xMax - xMin);
            try {
              const y = execute(parseProgram(src), { angle, ans, vars: { ...vars, x } }).value;
              if (Number.isFinite(y)) setHover({ x, y });
            } catch {
              setHover(null);
            }
            if (!drag.current) return;
            const dx = e.clientX - drag.current.x;
            const span = drag.current.max - drag.current.min;
            const shift = (-dx / rect.width) * span;
            setXMin(drag.current.min + shift);
            setXMax(drag.current.max + shift);
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        />
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
          <p className="quiet tabular-nums">
            {hover ? `x ${formatNum(hover.x)} · y ${formatNum(hover.y)}` : "Drag to pan. Trace with a finger."}
          </p>
          <p className="quiet tabular-nums">
            {formatNum(xMin)} … {formatNum(xMax)}
          </p>
        </div>
      </div>
      {err ? <p className="mt-2 text-sm text-amber">{err}</p> : null}
      <div className="mt-3 flex gap-2">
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
