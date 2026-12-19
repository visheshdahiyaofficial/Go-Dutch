import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { toPaise } from "../money";
import { SAMPLE_BILL } from "../sample-bill";
import type { Bill } from "../split/types";
import { AI_MODEL, aiMode, anthropic } from "./client";
import { assertBudget, cacheGet, cachePut, logUsage } from "./budget";

const Scope = z.enum(["all", "food", "liquor", "beverage", "nonliquor"]);
const BillSchema = z.object({
  restaurant: z.string().nullable(),
  date: z.string().nullable().describe("YYYY-MM-DD if printed"),
  items: z.array(
    z.object({
      name: z.string(),
      qty: z.number(),
      amount: z.number().describe("line amount in rupees, after qty"),
      category: z.enum(["food", "liquor", "beverage", "other"]),
    }),
  ),
  charges: z.array(
    z.object({
      kind: z.enum(["cgst", "sgst", "igst", "vat", "service", "packaging", "other"]),
      label: z.string(),
      rate: z.number().nullable(),
      amount: z.number().describe("rupees"),
      applies_to: Scope,
    }),
  ),
  discounts: z.array(z.object({ label: z.string(), amount: z.number().describe("positive rupees"), applies_to: Scope })),
  round_off: z.number().describe("rupees, may be negative, 0 if none"),
  printed_total: z.number().nullable().describe("final amount payable in rupees"),
});

const PROMPT = `Read this Indian restaurant bill photo and return its lines exactly as printed.
- items: every ordered dish/drink line with quantity and line amount (rupees). Keep the printed name.
- category: liquor for alcohol (beer, whisky, wine, cocktails...), beverage for soft drinks/tea/coffee/water/lassi, otherwise food.
- charges: CGST, SGST, IGST, VAT, service charge, packaging. applies_to: VAT on liquor -> "liquor"; GST when liquor is also on the bill -> "nonliquor"; otherwise "all".
- discounts: positive amounts.
- Do not include subtotal lines. Use null when something is not printed.`;

export async function scanBillWithAI(imageBase64: string, mediaType: "image/jpeg" | "image/png" | "image/webp", hash: string, who: string): Promise<{ bill: Bill; source: "ai" | "cache" | "mock" }> {
  const cached = await cacheGet<Bill>(`scan:${hash}`);
  if (cached) return { bill: cached, source: "cache" };
  if (aiMode() === "mock") return { bill: SAMPLE_BILL, source: "mock" };

  await assertBudget("scan", who);
  const msg = await anthropic().messages.parse({
    model: AI_MODEL,
    max_tokens: 8000,
    thinking: { type: "disabled" },
    output_config: { effort: "low", format: zodOutputFormat(BillSchema) },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
          { type: "text", text: PROMPT },
        ],
      },
    ],
  });
  await logUsage("scan", who, AI_MODEL, msg.usage);
  if (msg.stop_reason === "refusal") throw new Error("The AI couldn't read this photo. Please edit the items by hand.");
  if (msg.stop_reason === "max_tokens" || !msg.parsed_output) throw new Error("The bill was too long to read. Please edit the items by hand.");
  const o = msg.parsed_output;
  const bill: Bill = {
    restaurant: o.restaurant,
    date: o.date,
    items: o.items.map((it, i) => ({ id: `i${i + 1}`, name: it.name, qty: Math.max(1, Math.round(it.qty)), amount: toPaise(it.amount), category: it.category })),
    charges: o.charges.map((c, i) => ({ id: `c${i + 1}`, kind: c.kind, label: c.label, rate: c.rate, amount: toPaise(Math.abs(c.amount)), appliesTo: c.applies_to })),
    discounts: o.discounts.map((d, i) => ({ id: `d${i + 1}`, label: d.label, amount: toPaise(Math.abs(d.amount)), appliesTo: d.applies_to })),
    roundOff: toPaise(o.round_off),
    printedTotal: o.printed_total == null ? null : toPaise(o.printed_total),
  };
  await cachePut(`scan:${hash}`, "scan", bill);
  return { bill, source: "ai" };
}
