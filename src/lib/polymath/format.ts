/** Deterministic display — no locale, so server and client match. */

export function formatNum(n: number): string {
  if (n === Infinity) return "∞";
  if (n === -Infinity) return "−∞";
  if (Number.isNaN(n)) return "undefined";
  if (Object.is(n, -0)) n = 0;

  const neg = n < 0;
  const a = Math.abs(n);
  let body: string;

  if (a !== 0 && (a >= 1e10 || a < 1e-7)) {
    body = a
      .toExponential(6)
      .replace(/(\.\d*?)0+e/, "$1e")
      .replace(/\.e/, "e")
      .replace("e+", "e");
  } else {
    body = Number.parseFloat(a.toPrecision(12)).toString();
    const [int, frac] = body.split(".");
    const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
    body = frac !== undefined ? `${grouped}.${frac}` : grouped;
  }

  return neg ? `−${body}` : body;
}
