// Browser-side live totals using integer cents (mirrors server Decimal math, half-up rounding).
// The server recomputes everything on save and is the source of truth.

export const toCents = (v: string | number) => {
  const n = typeof v === "number" ? v : Number(String(v).trim() || 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

export const lineCents = (hours: string, rate: string) => Math.round((toCents(hours) * toCents(rate)) / 100);

export function totalsCents(lines: { hours: string; rate: string }[], taxRate: string, discount: string) {
  const lineTotals = lines.map((l) => lineCents(l.hours, l.rate));
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);
  const disc = Math.min(Math.max(toCents(discount), 0), subtotal);
  const tax = Math.round(((subtotal - disc) * toCents(taxRate)) / 10000);
  return { lineTotals, subtotal, discount: disc, tax, grandTotal: subtotal - disc + tax };
}

/** Split `total` cents by weights; last item absorbs rounding. */
export function allocateCents(total: number, weights: number[]) {
  if (!weights.length) return [];
  const w = weights.map((x) => Math.max(x, 0));
  const sum = w.reduce((a, b) => a + b, 0);
  const ws = sum === 0 ? w.map(() => 1) : w;
  const s = sum === 0 ? ws.length : sum;
  let running = 0;
  return ws.map((x, i) => {
    if (i === ws.length - 1) return total - running;
    const part = Math.round((total * x) / s);
    running += part;
    return part;
  });
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const fmtCents = (c: number) => usd.format(c / 100);
export const centsToInput = (c: number) => (c / 100).toFixed(2);
