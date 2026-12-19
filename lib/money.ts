// All money is integer minor units (paise for INR).
export type Paise = number;

export function toPaise(rupees: number | string): Paise {
  const n = typeof rupees === "string" ? parseFloat(rupees.replace(/[,₹\s]/g, "")) : rupees;
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromPaise(p: Paise): number {
  return p / 100;
}

const fmtCache = new Map<string, Intl.NumberFormat>();
export function formatMoney(p: Paise, currency = "INR"): string {
  let f = fmtCache.get(currency);
  if (!f) {
    f = new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
    fmtCache.set(currency, f);
  }
  return f.format(p / 100);
}

/** Plain "1,157.00" with no currency sign. */
export function formatAmount(p: Paise): string {
  return (p / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Split an integer total across weights with largest-remainder rounding,
 * so the parts always add up to exactly `total`.
 * Zero/empty weights fall back to an equal split.
 */
export function allocate(total: Paise, weights: number[]): Paise[] {
  const n = weights.length;
  if (n === 0) return [];
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  let w = weights.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  let sum = w.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    w = weights.map(() => 1);
    sum = n;
  }
  const raw = w.map((x) => (abs * x) / sum);
  const floors = raw.map((x) => Math.floor(x + 1e-9));
  let rest = abs - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((x, i) => ({ i, frac: x - Math.floor(x + 1e-9), w: w[i] }))
    .filter((o) => o.w > 0)
    .sort((a, b) => b.frac - a.frac || b.w - a.w || a.i - b.i);
  let k = 0;
  while (rest > 0 && order.length > 0) {
    floors[order[k % order.length].i] += 1;
    rest -= 1;
    k += 1;
  }
  return floors.map((x) => x * sign);
}
