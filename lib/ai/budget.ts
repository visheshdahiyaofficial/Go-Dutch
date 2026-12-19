import { and, eq, gte, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db, schema } from "../db";

// Claude Haiku 5.5: $0.10 / MTok input, $0.50 / MTok output (prompts ≤ 100K tokens).
const IN_PER_TOKEN = 0.1 / 1_000_000;
const OUT_PER_TOKEN = 0.5 / 1_000_000;
export const DAILY_LIMITS = { scan: 20, claims: 60 } as const;

export function budgetUsd() {
  return parseFloat(process.env.AI_BUDGET_USD ?? "1.80");
}

export async function spentUsd(): Promise<number> {
  const [row] = await db.select({ total: sql<string>`coalesce(sum(${schema.aiUsage.costUsd}), 0)` }).from(schema.aiUsage);
  return parseFloat(row?.total ?? "0");
}

export class BudgetError extends Error {}

/** Throws BudgetError if the global cap or this person's daily limit is reached. */
export async function assertBudget(kind: keyof typeof DAILY_LIMITS, who: string) {
  const spent = await spentUsd();
  if (spent >= budgetUsd()) throw new BudgetError("The AI budget for this demo is used up. You can still edit the bill by hand.");
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.aiUsage)
    .where(and(eq(schema.aiUsage.kind, kind), eq(schema.aiUsage.userId, who), gte(schema.aiUsage.createdAt, since)));
  if ((row?.n ?? 0) >= DAILY_LIMITS[kind]) throw new BudgetError("You've reached today's AI limit. You can still edit the bill by hand.");
}

export async function logUsage(kind: string, who: string, model: string, usage: { input_tokens: number; output_tokens: number }) {
  const cost = usage.input_tokens * IN_PER_TOKEN + usage.output_tokens * OUT_PER_TOKEN;
  await db.insert(schema.aiUsage).values({
    id: nanoid(),
    kind,
    userId: who,
    model,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    costUsd: cost.toFixed(6),
  });
  return cost;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const [row] = await db.select().from(schema.aiCache).where(eq(schema.aiCache.key, key)).limit(1);
  return (row?.result as T) ?? null;
}

export async function cachePut(key: string, kind: string, result: unknown) {
  await db.insert(schema.aiCache).values({ key, kind, result }).onConflictDoNothing();
}
