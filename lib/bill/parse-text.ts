import { toPaise } from "../money";
import type { Bill, BillCharge, BillDiscount, BillItem, ChargeKind, ItemCategory, Scope } from "../split/types";

const LIQUOR = /\b(beer|kf|kingfisher|bud(weiser)?|heineken|corona|tuborg|carlsberg|whisky|whiskey|vodka|rum|gin|wine|tequila|brandy|scotch|liit|cocktail|pint|pitcher|shot|sangria|breezer|old monk|jd|jack|absolut|smirnoff|bacardi|ipa|lager|stout|ale|draught|draft|cider)\b/i;
const BEVERAGE = /\b(coke|pepsi|sprite|fanta|thums|limca|soda|water|bisleri|lassi|chaas|chhaas|buttermilk|juice|shake|smoothie|tea|chai|coffee|latte|cappuccino|espresso|mocktail|lemonade|nimbu|lime|cold drink|soft drink|red bull|virgin|mojito|iced)\b/i;

export function guessCategory(name: string): ItemCategory {
  if (LIQUOR.test(name)) return "liquor";
  if (BEVERAGE.test(name)) return "beverage";
  return "food";
}

const NUM = /-?\d+(?:,\d{2,3})*(?:\.\d{1,2})?/g;

const SKIP = /\b(sub\s*-?\s*total|subtotal|total\s*qty|total\s*items|no\.?\s*of\s*items|items?\s*:|gstin|fssai|invoice|bill\s*no|table|date|time|cashier|server|steward|pax|covers|thank|visit|phone|ph\.?|mob|tel|kot|order\s*no|hsn|sac|cin|pan|amount\s*in\s*words|tender|cash|card|upi|paid|change|balance|net\s*taxable|taxable)\b/i;
const TOTAL = /\b(grand\s*total|net\s*(amount|payable|total)|total\s*(amount|payable|due|bill)|bill\s*(amount|total)|amount\s*payable|payable|total)\b/i;
const ROUND = /\b(round(ed)?\s*-?\s*off|r\/?o|rounding)\b/i;
const DISCOUNT = /\b(discount|disc\.?|less|offer|promo|coupon|savings?)\b/i;
const CHARGE: [RegExp, ChargeKind][] = [
  [/\bcgst\b/i, "cgst"],
  [/\bsgst\b|\butgst\b/i, "sgst"],
  [/\bigst\b/i, "igst"],
  [/\bvat\b/i, "vat"],
  [/\b(service\s*charge|service\s*chg|s\.?\s*c\.?|svc|service)\b/i, "service"],
  [/\b(packing|packaging|container|parcel)\b/i, "packaging"],
  [/\b(gst|tax|cess|surcharge)\b/i, "other"],
];

function numbersIn(line: string): number[] {
  const m = line.match(NUM) ?? [];
  return m.map((s) => parseFloat(s.replace(/,/g, ""))).filter((x) => Number.isFinite(x));
}

function rateIn(line: string): number | null {
  const m = line.match(/(\d+(?:\.\d+)?)\s*%/);
  return m ? parseFloat(m[1]) : null;
}

function lastAmount(line: string): number | null {
  // The money value is the last number on the line, ignoring "%" rates.
  const cleaned = line.replace(/\d+(?:\.\d+)?\s*%/g, " ");
  const nums = numbersIn(cleaned);
  return nums.length ? nums[nums.length - 1] : null;
}

function cleanName(s: string): string {
  return s
    .replace(NUM, " ")
    .replace(/[|*_=~:@#]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s.\-]+|[\s.\-]+$/g, "")
    .trim();
}

/** Turn raw OCR text of an Indian restaurant bill into a structured bill. Pure, no network. */
export function parseBillText(text: string): Bill {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const items: BillItem[] = [];
  const charges: BillCharge[] = [];
  const discounts: BillDiscount[] = [];
  let roundOff = 0;
  let printedTotal: number | null = null;
  let restaurant: string | null = null;
  let date: string | null = null;
  let seenItems = false;

  for (const line of lines) {
    const dm = line.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (dm && !date) {
      const y = dm[3].length === 2 ? `20${dm[3]}` : dm[3];
      date = `${y}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
    }
    if (!restaurant && !seenItems && /[a-z]{3,}/i.test(line) && !/\d{3,}/.test(line) && !SKIP.test(line)) {
      restaurant = line.replace(/[^\w\s&'.-]/g, "").trim() || null;
      continue;
    }

    const amt = lastAmount(line);
    if (amt == null) continue;

    if (ROUND.test(line)) {
      const neg = /-\s*\d/.test(line) || /\(-\)|less/i.test(line);
      roundOff = toPaise(neg ? -Math.abs(amt) : amt);
      continue;
    }
    if (DISCOUNT.test(line)) {
      const scope: Scope = /food/i.test(line) ? "food" : /liquor|bar|drink/i.test(line) ? "liquor" : "all";
      discounts.push({ id: `d${discounts.length + 1}`, label: cleanName(line) || "Discount", amount: toPaise(Math.abs(amt)), appliesTo: scope });
      continue;
    }
    const ck = CHARGE.find(([re]) => re.test(line));
    if (ck && !/\btotal\b/i.test(line)) {
      const kind = ck[1];
      charges.push({
        id: `c${charges.length + 1}`,
        kind,
        label: cleanName(line.replace(/@/g, " ")) || kind.toUpperCase(),
        rate: rateIn(line),
        amount: toPaise(Math.abs(amt)),
        appliesTo: "all", // fixed up below once we know the items
      });
      continue;
    }
    if (TOTAL.test(line) && !/sub\s*-?\s*total/i.test(line)) {
      if (/grand|net|payable|bill/i.test(line) || printedTotal == null) printedTotal = toPaise(amt);
      continue;
    }
    if (SKIP.test(line)) continue;

    // Item line: NAME [qty] [rate] amount
    const name = cleanName(line);
    if (!name || name.length < 2 || !/[a-z]/i.test(name)) continue;
    const nums = numbersIn(line.slice(line.search(/[a-z]/i)));
    let qty = 1;
    if (nums.length >= 3) {
      const [q, r, a] = nums.slice(-3);
      if (Number.isInteger(q) && q > 0 && q < 100 && Math.abs(q * r - a) < 1.01) qty = q;
    } else if (nums.length === 2) {
      const [q, a] = nums.slice(-2);
      if (Number.isInteger(q) && q > 0 && q < 50 && a > q) qty = q;
    }
    if (amt <= 0) continue;
    seenItems = true;
    items.push({ id: `i${items.length + 1}`, name: titleCase(name), qty, amount: toPaise(amt), category: guessCategory(name) });
  }

  const hasLiquor = items.some((i) => i.category === "liquor");
  for (const c of charges) {
    if (c.kind === "vat") c.appliesTo = hasLiquor ? "liquor" : "all";
    else if (["cgst", "sgst", "igst"].includes(c.kind)) c.appliesTo = hasLiquor ? "nonliquor" : "all";
    else c.appliesTo = "all";
  }

  return { restaurant, date, items, charges, discounts, roundOff, printedTotal };
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}
