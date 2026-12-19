import type { Paise } from "../money";

export interface Transfer {
  from: string;
  to: string;
  amount: Paise;
}

/**
 * balances: positive = is owed money, negative = owes money. Must sum to 0.
 * Greedy: repeatedly settle the largest debtor against the largest creditor.
 */
export function simplifyDebts(balances: Record<string, Paise>): Transfer[] {
  const debtors = Object.entries(balances)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, v: -v }));
  const creditors = Object.entries(balances)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, v }));
  const out: Transfer[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort((a, b) => b.v - a.v);
    creditors.sort((a, b) => b.v - a.v);
    const d = debtors[0];
    const c = creditors[0];
    const amt = Math.min(d.v, c.v);
    if (amt > 0) out.push({ from: d.id, to: c.id, amount: amt });
    d.v -= amt;
    c.v -= amt;
    if (d.v <= 0) debtors.shift();
    if (c.v <= 0) creditors.shift();
  }
  return out;
}

/** Net = paid − owed for each person. */
export function netBalances(paid: Record<string, Paise>, owed: Record<string, Paise>): Record<string, Paise> {
  const ids = new Set([...Object.keys(paid), ...Object.keys(owed)]);
  const out: Record<string, Paise> = {};
  for (const id of ids) out[id] = (paid[id] ?? 0) - (owed[id] ?? 0);
  return out;
}

/** Turn a list of pairwise debts into net balances. */
export function balancesFromDebts(debts: Transfer[]): Record<string, Paise> {
  const out: Record<string, Paise> = {};
  for (const d of debts) {
    out[d.from] = (out[d.from] ?? 0) - d.amount;
    out[d.to] = (out[d.to] ?? 0) + d.amount;
  }
  return out;
}
