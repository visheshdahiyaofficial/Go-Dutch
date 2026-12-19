import { createHash } from "node:crypto";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Claim } from "../split/types";
import { AI_MODEL, aiMode, anthropic } from "./client";
import { assertBudget, cacheGet, cachePut, logUsage } from "./budget";

export interface Leftover {
  participantId: string;
  phrase: string;
}

const ClaimsSchema = z.object({
  claims: z.array(
    z.object({
      participant_id: z.string(),
      item_id: z.string(),
      fraction: z.number().nullable().describe("share of the item, e.g. 0.5 for half; null if they shared it equally"),
    }),
  ),
  unresolved: z.array(z.string()).describe("phrases that name nothing on the bill"),
});

/** One batched call for every phrase the rules parser couldn't place. */
export async function resolveLeftoversWithAI(
  leftovers: Leftover[],
  items: { id: string; name: string; qty: number }[],
  people: { id: string; name: string }[],
  who: string,
): Promise<{ claims: Claim[]; unresolved: string[]; source: "ai" | "cache" | "mock" }> {
  if (!leftovers.length) return { claims: [], unresolved: [], source: "cache" };
  const key = "claims:" + createHash("sha256").update(JSON.stringify({ leftovers, items, people })).digest("hex");
  const cached = await cacheGet<{ claims: Claim[]; unresolved: string[] }>(key);
  if (cached) return { ...cached, source: "cache" };
  if (aiMode() === "mock") return { claims: [], unresolved: leftovers.map((l) => l.phrase), source: "mock" };

  await assertBudget("claims", who);
  const prompt = `Bill items (id: name x qty):
${items.map((i) => `${i.id}: ${i.name} x${i.qty}`).join("\n")}

People (id: name):
${people.map((p) => `${p.id}: ${p.name}`).join("\n")}

Each phrase below is part of a voice note (English or Hindi/Hinglish) by the given person saying what they ate or drank. Map each to bill items. Bill names may be abbreviated (PNR TKKA = paneer tikka). "shared with X" means both get a null-fraction claim. Skip negations.
${leftovers.map((l) => `- ${l.participantId}: "${l.phrase}"`).join("\n")}`;

  const msg = await anthropic().messages.parse({
    model: AI_MODEL,
    max_tokens: 4000,
    thinking: { type: "disabled" },
    output_config: { effort: "low", format: zodOutputFormat(ClaimsSchema) },
    messages: [{ role: "user", content: prompt }],
  });
  await logUsage("claims", who, AI_MODEL, msg.usage);
  if (msg.stop_reason === "refusal" || !msg.parsed_output) return { claims: [], unresolved: leftovers.map((l) => l.phrase), source: "ai" };
  const itemIds = new Set(items.map((i) => i.id));
  const personIds = new Set(people.map((p) => p.id));
  const claims: Claim[] = msg.parsed_output.claims
    .filter((c) => itemIds.has(c.item_id) && personIds.has(c.participant_id))
    .map((c) => ({ participantId: c.participant_id, itemId: c.item_id, fraction: c.fraction == null ? null : Math.max(0, Math.min(1, c.fraction)) }));
  const result = { claims, unresolved: msg.parsed_output.unresolved };
  await cachePut(key, "claims", result);
  return { ...result, source: "ai" };
}
