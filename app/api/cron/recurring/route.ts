import { and, eq, lte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { createGroupExpense, type ExpenseInput } from "@/lib/expenses";

export const maxDuration = 60;

/** Daily Vercel Cron: adds every recurring expense that is due. */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const due = await db
    .select()
    .from(schema.recurringRules)
    .where(and(eq(schema.recurringRules.active, true), lte(schema.recurringRules.nextRun, new Date())));
  let created = 0;
  for (const rule of due) {
    const [creator] = await db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(eq(schema.user.id, rule.createdBy)).limit(1);
    if (!creator) continue;
    const r = await createGroupExpense(rule.template as ExpenseInput, creator, "repeated");
    const next = new Date(rule.nextRun);
    if (rule.frequency === "weekly") next.setDate(next.getDate() + 7);
    else next.setMonth(next.getMonth() + 1);
    await db.update(schema.recurringRules).set({ nextRun: next, active: r.error ? false : true }).where(eq(schema.recurringRules.id, rule.id));
    if (!r.error) created++;
  }
  return Response.json({ due: due.length, created });
}
