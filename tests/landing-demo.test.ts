import { expect, it } from "vitest";
import { computeSplit, billTotal } from "@/lib/split/engine";
import { parseBillText } from "@/lib/bill/parse-text";
import { SAMPLE_OCR_TEXT } from "@/lib/sample-bill";

// The landing page animates this exact split; keep its totals honest (components/landing-demo.tsx TOTALS).
it("landing demo totals come from the real engine", () => {
  const bill = parseBillText(SAMPLE_OCR_TEXT);
  const ids = Object.fromEntries(bill.items.map((i) => [i.name, i.id]));
  const people = [
    { id: "you", name: "You", upiId: null },
    { id: "riya", name: "Riya", upiId: null },
    { id: "aman", name: "Aman", upiId: null },
  ];
  const c = (p: string, item: string, fraction: number | null) => ({ participantId: p, itemId: ids[item], fraction });
  const claims = [c("you", "Pnr Tkka", null), c("you", "Grlc Naan", 0.5), c("riya", "Grlc Naan", 0.5), c("riya", "Chkn Biryani", 0.5), c("aman", "Chkn Biryani", 0.5), c("aman", "Kf Beer Ml", null)];
  const s = computeSplit(bill, people, claims, { amount: 0, mode: "equal" });
  expect(billTotal(bill)).toBe(115700);
  expect(s.people.map((p) => p.total)).toEqual([37627, 24754, 53319]);
});
