import { Prisma } from "@prisma/client";

/**
 * All currency math runs on Prisma.Decimal (decimal.js) and is rounded
 * half-up to cents. Floats never touch money.
 */
export const D = (v: Prisma.Decimal.Value | null | undefined) => new Prisma.Decimal(v ?? 0);

export const cents = (v: Prisma.Decimal) => v.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export interface LineInput {
  hours: Prisma.Decimal.Value;
  rate: Prisma.Decimal.Value;
}

export interface Totals {
  lineTotals: Prisma.Decimal[];
  subtotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  taxRate: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  grandTotal: Prisma.Decimal;
}

/**
 * subtotal   = Σ round(hours × rate)
 * discount   = min(discount, subtotal)           (applied before tax)
 * tax        = round((subtotal − discount) × taxRate / 100)
 * grandTotal = subtotal − discount + tax
 */
export function computeTotals(
  lines: LineInput[],
  taxRate: Prisma.Decimal.Value = 0,
  discountAmount: Prisma.Decimal.Value = 0,
): Totals {
  const lineTotals = lines.map((l) => cents(D(l.hours).mul(D(l.rate))));
  const subtotal = cents(lineTotals.reduce((a, b) => a.add(b), D(0)));
  const discount = cents(Prisma.Decimal.min(Prisma.Decimal.max(D(discountAmount), 0), subtotal));
  const rate = D(taxRate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const taxAmount = cents(subtotal.sub(discount).mul(rate).div(100));
  const grandTotal = cents(subtotal.sub(discount).add(taxAmount));
  return { lineTotals, subtotal, discountAmount: discount, taxRate: rate, taxAmount, grandTotal };
}

/**
 * Split `total` across weights (e.g. percentages or previous amounts),
 * rounding to cents with the last item absorbing the remainder so the
 * schedule always sums exactly to `total`.
 */
export function allocate(total: Prisma.Decimal, weights: Prisma.Decimal.Value[]): Prisma.Decimal[] {
  if (weights.length === 0) return [];
  const w = weights.map((x) => Prisma.Decimal.max(D(x), 0));
  let sum = w.reduce((a, b) => a.add(b), D(0));
  const ws = sum.isZero() ? w.map(() => D(1)) : w;
  if (sum.isZero()) sum = D(ws.length);
  const out: Prisma.Decimal[] = [];
  let running = D(0);
  ws.forEach((x, i) => {
    if (i === ws.length - 1) {
      out.push(cents(total.sub(running)));
    } else {
      const part = cents(total.mul(x).div(sum));
      out.push(part);
      running = running.add(part);
    }
  });
  return out;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatUSD(v: Prisma.Decimal.Value | null | undefined): string {
  return usd.format(Number(D(v).toFixed(2)));
}
