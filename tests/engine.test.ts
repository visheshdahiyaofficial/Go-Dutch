import { describe, expect, it } from "vitest";
import { allocate } from "@/lib/money";
import { computeSplit, reconciles } from "@/lib/split/engine";
import { simplifyDebts } from "@/lib/split/simplify";
import { SAMPLE_BILL, SAMPLE_OCR_TEXT } from "@/lib/sample-bill";
import { parseBillText } from "@/lib/bill/parse-text";
import { parseClaims, skeleton } from "@/lib/claims/parse";
import type { Bill } from "@/lib/split/types";

const people = [
  { id: "you", name: "You" },
  { id: "riya", name: "Riya" },
  { id: "aman", name: "Aman" },
];

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("allocate", () => {
  it("always sums exactly", () => {
    for (const total of [1, 7, 100, 9999, -101, 115700]) {
      const parts = allocate(total, [1, 1, 1]);
      expect(sum(parts)).toBe(total);
    }
    expect(allocate(100, [0, 0])).toEqual([50, 50]);
    expect(sum(allocate(5190, [37600, 24000, 50800]))).toBe(5190);
  });
});

describe("computeSplit on the deck's worked example", () => {
  const claims = [
    { participantId: "you", itemId: "i1", fraction: null },
    { participantId: "you", itemId: "i2", fraction: 0.5 },
    { participantId: "riya", itemId: "i2", fraction: 0.5 },
    { participantId: "riya", itemId: "i3", fraction: 0.5 },
    { participantId: "aman", itemId: "i3", fraction: 0.5 },
    { participantId: "aman", itemId: "i4", fraction: null },
  ];
  const r = computeSplit(SAMPLE_BILL, people, claims);

  it("matches the printed total to the paisa", () => {
    expect(reconciles(SAMPLE_BILL)).toBe(true);
    expect(sum(r.people.map((p) => p.total))).toBe(115700);
    expect(r.grandTotal).toBe(115700);
  });

  it("gives the expected per-person totals", () => {
    const t = Object.fromEntries(r.people.map((p) => [p.participantId, p.total]));
    expect(t).toEqual({ you: 37627, riya: 24754, aman: 53319 });
  });

  it("puts liquor VAT only on the drinker", () => {
    const vat = r.people.map((p) => p.charges.find((c) => c.chargeId === "c4")!.amount);
    expect(vat).toEqual([0, 0, 3000]);
  });
});

describe("computeSplit edge cases", () => {
  const bill: Bill = {
    items: [{ id: "a", name: "Pizza", qty: 1, amount: 100000, category: "food" }],
    charges: [{ id: "s", kind: "service", label: "SC 10%", amount: 10000, appliesTo: "all" }],
    discounts: [],
    roundOff: 0,
    printedTotal: 110000,
  };
  it("splits thirds exactly", () => {
    const r = computeSplit(bill, people, people.map((p) => ({ participantId: p.id, itemId: "a", fraction: null })));
    expect(sum(r.people.map((p) => p.total))).toBe(110000);
    expect(r.people.map((p) => p.total).sort()).toEqual([36666, 36667, 36667]);
  });
  it("shares unclaimed items with everyone and reports them", () => {
    const r = computeSplit(bill, people, []);
    expect(r.unclaimedItemIds).toEqual(["a"]);
    expect(sum(r.people.map((p) => p.total))).toBe(110000);
  });
  it("normalises over-claimed items", () => {
    const r = computeSplit(bill, people, [
      { participantId: "you", itemId: "a", fraction: 1 },
      { participantId: "riya", itemId: "a", fraction: 1 },
    ]);
    expect(r.overclaimedItemIds).toEqual(["a"]);
    expect(r.people[2].total).toBe(0);
  });
  it("adds tip equally or proportionally", () => {
    const claims = [{ participantId: "you", itemId: "a", fraction: 1 }];
    const eq = computeSplit(bill, people, claims, { amount: 3000, mode: "equal" });
    expect(eq.people.map((p) => p.tip)).toEqual([1000, 1000, 1000]);
    const pr = computeSplit(bill, people, claims, { amount: 3000, mode: "proportional" });
    expect(pr.people.map((p) => p.tip)).toEqual([3000, 0, 0]);
  });
});

describe("simplifyDebts", () => {
  it("collapses a chain into one payment", () => {
    // Aman owes Riya 300, Riya owes You 300
    const t = simplifyDebts({ aman: -30000, riya: 0, you: 30000 });
    expect(t).toEqual([{ from: "aman", to: "you", amount: 30000 }]);
  });
  it("settles everyone", () => {
    const t = simplifyDebts({ a: -500, b: -300, c: 600, d: 200 });
    expect(sum(t.map((x) => x.amount))).toBe(800);
    expect(t.length).toBeLessThanOrEqual(3);
  });
});

describe("parseBillText", () => {
  it("reads the sample OCR text and reconciles without AI", () => {
    const b = parseBillText(SAMPLE_OCR_TEXT);
    expect(b.items).toHaveLength(4);
    expect(b.items[1].qty).toBe(2);
    expect(b.items[3].category).toBe("liquor");
    expect(b.printedTotal).toBe(115700);
    expect(b.roundOff).toBe(20);
    expect(b.discounts[0].amount).toBe(8200);
    expect(b.charges.find((c) => c.kind === "vat")!.appliesTo).toBe("liquor");
    expect(reconciles(b)).toBe(true);
  });
});

describe("parseClaims", () => {
  const items = [
    { id: "i1", name: "PNR TKKA", qty: 1 },
    { id: "i2", name: "GRLC NAAN", qty: 2 },
    { id: "i3", name: "CHKN BIRYANI", qty: 1 },
    { id: "i4", name: "KF BEER 650ML", qty: 1 },
  ];
  it("skeletons match bill abbreviations", () => {
    expect(skeleton("paneer")).toBe(skeleton("pnr"));
    expect(skeleton("garlic")).toBe(skeleton("grlc"));
  });
  it("parses English", () => {
    const r = parseClaims("I had the paneer tikka and half the garlic naan", items, people, "you");
    expect(r.leftovers).toEqual([]);
    expect(r.claims).toEqual([
      { participantId: "you", itemId: "i1", fraction: null },
      { participantId: "you", itemId: "i2", fraction: 0.5 },
    ]);
  });
  it("parses Hinglish", () => {
    const r = parseClaims("maine aadha garlic naan aur aadhi biryani khayi", items, people, "riya");
    expect(r.claims).toEqual([
      { participantId: "riya", itemId: "i2", fraction: 0.5 },
      { participantId: "riya", itemId: "i3", fraction: 0.5 },
    ]);
  });
  it("parses Devanagari Hindi", () => {
    const r = parseClaims("मैंने पनीर टिक्का और एक नान खाया", items, people, "you");
    expect(r.claims).toEqual([
      { participantId: "you", itemId: "i1", fraction: null },
      { participantId: "you", itemId: "i2", fraction: 0.5 },
    ]);
  });
  it("handles 'shared with' and negation", () => {
    const r = parseClaims("I shared the biryani with Aman, I didn't have the beer", items, people, "riya");
    expect(r.claims).toEqual([
      { participantId: "riya", itemId: "i3", fraction: null },
      { participantId: "aman", itemId: "i3", fraction: null },
    ]);
  });
  it("sends unknown phrases to leftovers", () => {
    const r = parseClaims("I had the thing with the green sauce", items, people, "you");
    expect(r.claims).toEqual([]);
    expect(r.leftovers.length).toBe(1);
  });
});
