import { allocate, type Paise } from "../money";
import type { Bill, BillItem, Claim, Participant, PersonShare, Scope, SplitResult, TipInput } from "./types";

export function inScope(item: BillItem, scope: Scope): boolean {
  switch (scope) {
    case "all":
      return true;
    case "food":
      return item.category === "food" || item.category === "other";
    case "liquor":
      return item.category === "liquor";
    case "beverage":
      return item.category === "beverage";
    case "nonliquor":
      return item.category !== "liquor";
  }
}

/** Resolve each item's claims into per-participant fractions that sum to 1. */
export function resolveItemFractions(
  bill: Bill,
  participants: Participant[],
  claims: Claim[],
): { fractions: Map<string, Map<string, number>>; unclaimed: string[]; partly: string[]; over: string[] } {
  const ids = new Set(participants.map((p) => p.id));
  const fractions = new Map<string, Map<string, number>>();
  const unclaimed: string[] = [];
  const partly: string[] = [];
  const over: string[] = [];

  for (const item of bill.items) {
    const cs = claims.filter((c) => c.itemId === item.id && ids.has(c.participantId));
    // merge duplicate claims by the same person
    const fixed = new Map<string, number>();
    const shares = new Set<string>();
    for (const c of cs) {
      if (c.fraction == null) shares.add(c.participantId);
      else fixed.set(c.participantId, (fixed.get(c.participantId) ?? 0) + Math.max(0, c.fraction));
    }
    for (const pid of fixed.keys()) shares.delete(pid);

    const m = new Map<string, number>();
    if (fixed.size === 0 && shares.size === 0) {
      unclaimed.push(item.id);
      for (const p of participants) m.set(p.id, 1 / participants.length);
      fractions.set(item.id, m);
      continue;
    }
    let fixedSum = [...fixed.values()].reduce((a, b) => a + b, 0);
    if (fixedSum > 1 + 1e-6) {
      over.push(item.id);
      for (const [pid, f] of fixed) m.set(pid, f / fixedSum);
      for (const pid of shares) m.set(pid, 0);
      fixedSum = 1;
    } else {
      for (const [pid, f] of fixed) m.set(pid, f);
    }
    const rest = Math.max(0, 1 - fixedSum);
    if (shares.size > 0) {
      for (const pid of shares) m.set(pid, rest / shares.size);
    } else if (rest > 1e-6) {
      // "I had half the naan" and nobody else claimed the other half: spread it over everyone.
      partly.push(item.id);
      for (const p of participants) m.set(p.id, (m.get(p.id) ?? 0) + rest / participants.length);
    }
    fractions.set(item.id, m);
  }
  return { fractions, unclaimed, partly, over };
}

type Alloc = (total: number, weights: number[]) => number[];

/** Unrounded proportional split (used to find each person's exact total). */
function exactAlloc(total: number, weights: number[]): number[] {
  const w = weights.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  const s = w.reduce((a, b) => a + b, 0);
  if (s <= 0) return weights.map(() => total / weights.length);
  return w.map((x) => (total * x) / s);
}

export function computeSplit(
  bill: Bill,
  participants: Participant[],
  claims: Claim[],
  tip: TipInput = { amount: 0, mode: "equal" },
): SplitResult {
  const rounded = pipeline(bill, participants, claims, tip, allocate);
  const exact = pipeline(bill, participants, claims, tip, exactAlloc);
  // One largest-remainder rounding of the grand total by each person's exact share,
  // so no person collects several rounding paise. Displayed round-off absorbs the difference.
  const grand = billTotal(bill) + tip.amount;
  const totals = allocate(grand, exact.people.map((p) => p.total));
  rounded.people.forEach((p, j) => {
    const lines = p.gross - p.discount + p.charges.reduce((a, c) => a + c.amount, 0) + p.tip;
    p.total = totals[j];
    p.roundOff = totals[j] - lines;
  });
  return rounded;
}

function pipeline(
  bill: Bill,
  participants: Participant[],
  claims: Claim[],
  tip: TipInput,
  allocate: Alloc,
): SplitResult {
  const n = participants.length;
  const { fractions, unclaimed, partly, over } = resolveItemFractions(bill, participants, claims);

  // cell[item][person] = gross paise
  const cells: number[][] = bill.items.map((item) => {
    const f = fractions.get(item.id)!;
    return allocate(
      item.amount,
      participants.map((p) => f.get(p.id) ?? 0),
    );
  });

  // Discounts: proportional to gross on items in scope, tracked per cell so later charges use post-discount values.
  const net: number[][] = cells.map((row) => [...row]);
  const discountPer: number[] = new Array(n).fill(0);
  for (const d of bill.discounts) {
    const coords: [number, number][] = [];
    const weights: number[] = [];
    bill.items.forEach((item, i) => {
      if (!inScope(item, d.appliesTo)) return;
      for (let j = 0; j < n; j++) {
        coords.push([i, j]);
        weights.push(cells[i][j]);
      }
    });
    if (coords.length === 0) {
      bill.items.forEach((_, i) => {
        for (let j = 0; j < n; j++) {
          coords.push([i, j]);
          weights.push(cells[i][j]);
        }
      });
    }
    const parts = allocate(d.amount, weights);
    parts.forEach((amt, k) => {
      const [i, j] = coords[k];
      net[i][j] -= amt;
      discountPer[j] += amt;
    });
  }

  // Charges: proportional to post-discount amounts on items in scope.
  const chargePer: number[][] = participants.map(() => []);
  for (const c of bill.charges) {
    const base = new Array(n).fill(0);
    let any = false;
    bill.items.forEach((item, i) => {
      if (!inScope(item, c.appliesTo)) return;
      any = true;
      for (let j = 0; j < n; j++) base[j] += net[i][j];
    });
    if (!any) bill.items.forEach((_, i) => { for (let j = 0; j < n; j++) base[j] += net[i][j]; });
    const parts = allocate(c.amount, base);
    parts.forEach((amt, j) => chargePer[j].push(amt));
  }

  const subtotal = participants.map((_, j) => {
    const items = cells.reduce((a, row) => a + row[j], 0);
    const charges = chargePer[j].reduce((a, b) => a + b, 0);
    return items - discountPer[j] + charges;
  });

  const tipPer = tip.amount
    ? tip.mode === "equal"
      ? allocate(tip.amount, participants.map(() => 1))
      : allocate(tip.amount, subtotal)
    : new Array(n).fill(0);

  const preRound = subtotal.map((s, j) => s + tipPer[j]);
  const roundPer = bill.roundOff ? allocate(bill.roundOff, preRound) : new Array(n).fill(0);

  const people: PersonShare[] = participants.map((p, j) => {
    const items = bill.items
      .map((item, i) => ({ itemId: item.id, name: item.name, amount: cells[i][j], fraction: fractions.get(item.id)?.get(p.id) ?? 0 }))
      .filter((x) => x.amount !== 0 || x.fraction > 0);
    const gross = cells.reduce((a, row) => a + row[j], 0);
    return {
      participantId: p.id,
      name: p.name,
      items,
      gross,
      discount: discountPer[j],
      charges: bill.charges.map((c, k) => ({ chargeId: c.id, label: c.label, amount: chargePer[j][k] })),
      tip: tipPer[j],
      roundOff: roundPer[j],
      total: preRound[j] + roundPer[j],
    };
  });

  return {
    people,
    grandTotal: billTotal(bill) + tip.amount,
    unclaimedItemIds: unclaimed,
    partlyClaimedItemIds: partly,
    overclaimedItemIds: over,
  };
}

export function billTotal(bill: Bill): Paise {
  const items = bill.items.reduce((a, i) => a + i.amount, 0);
  const disc = bill.discounts.reduce((a, d) => a + d.amount, 0);
  const ch = bill.charges.reduce((a, c) => a + c.amount, 0);
  return items - disc + ch + (bill.roundOff || 0);
}

/** Does the bill add up to the printed total (within ₹1)? */
export function reconciles(bill: Bill, tolerance: Paise = 100): boolean {
  if (!bill.items.length) return false;
  if (bill.printedTotal == null || bill.printedTotal <= 0) return false;
  return Math.abs(billTotal(bill) - bill.printedTotal) <= tolerance;
}

/** Equal split of the same total, for the "you'd have lost ₹X" comparison. */
export function equalSplit(total: Paise, n: number): Paise[] {
  return allocate(total, new Array(n).fill(1));
}
