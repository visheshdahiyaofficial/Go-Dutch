import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "./db";

type ShareRow = { expenseId: string; userId: string | null; memberId: string | null; name: string; paid: number; owed: number };

async function liveExpenseIds(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const rows = await db
    .select({ id: schema.expenses.id, status: schema.expenses.status })
    .from(schema.expenses)
    .where(and(inArray(schema.expenses.id, ids), isNull(schema.expenses.deletedAt)));
  return new Set(rows.filter((r) => r.status === "confirmed").map((r) => r.id));
}

/** Net per group member: positive = gets money back. */
export async function groupBalances(groupId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ memberId: schema.expenseShares.memberId, paid: schema.expenseShares.paid, owed: schema.expenseShares.owed })
    .from(schema.expenseShares)
    .innerJoin(schema.expenses, eq(schema.expenses.id, schema.expenseShares.expenseId))
    .where(and(eq(schema.expenses.groupId, groupId), isNull(schema.expenses.deletedAt), eq(schema.expenses.status, "confirmed")));
  const m = new Map<string, number>();
  for (const r of rows) if (r.memberId) m.set(r.memberId, (m.get(r.memberId) ?? 0) + r.paid - r.owed);
  return m;
}

export interface PairBalance {
  key: string; // userId or name:<lowercased name>
  userId: string | null;
  name: string;
  amount: number; // positive: they owe me
}

/** Pairwise balances between `userId` and everyone they share expenses with. */
export async function friendBalances(userId: string): Promise<{ pairs: PairBalance[]; overall: number }> {
  const mine = await db.select({ expenseId: schema.expenseShares.expenseId }).from(schema.expenseShares).where(eq(schema.expenseShares.userId, userId));
  const live = await liveExpenseIds([...new Set(mine.map((r) => r.expenseId))]);
  if (!live.size) return { pairs: [], overall: 0 };
  const rows: ShareRow[] = await db
    .select({
      expenseId: schema.expenseShares.expenseId,
      userId: schema.expenseShares.userId,
      memberId: schema.expenseShares.memberId,
      name: schema.expenseShares.name,
      paid: schema.expenseShares.paid,
      owed: schema.expenseShares.owed,
    })
    .from(schema.expenseShares)
    .where(inArray(schema.expenseShares.expenseId, [...live]));
  const byExp = new Map<string, ShareRow[]>();
  for (const r of rows) byExp.set(r.expenseId, [...(byExp.get(r.expenseId) ?? []), r]);

  const pairs = new Map<string, PairBalance>();
  let overall = 0;
  for (const shares of byExp.values()) {
    const me = shares.find((s) => s.userId === userId);
    if (!me) continue;
    const myNet = me.paid - me.owed;
    overall += myNet;
    if (myNet === 0) continue;
    const others = shares.filter((s) => s !== me).map((s) => ({ s, net: s.paid - s.owed }));
    // Each debtor owes creditors in proportion to what the creditors are owed.
    const opposite = others.filter((o) => (myNet > 0 ? o.net < 0 : o.net > 0));
    const sumOpp = opposite.reduce((a, o) => a + Math.abs(o.net), 0);
    const sameSide = shares.filter((s) => (myNet > 0 ? s.paid - s.owed > 0 : s.paid - s.owed < 0)).reduce((a, s) => a + Math.abs(s.paid - s.owed), 0);
    for (const o of opposite) {
      const amt = Math.round((Math.abs(o.net) * Math.abs(myNet)) / Math.max(sameSide, 1));
      void sumOpp;
      const key = o.s.userId ?? `name:${o.s.name.toLowerCase()}`;
      const prev = pairs.get(key) ?? { key, userId: o.s.userId, name: o.s.name, amount: 0 };
      prev.amount += myNet > 0 ? amt : -amt;
      pairs.set(key, prev);
    }
  }
  return { pairs: [...pairs.values()].filter((p) => p.amount !== 0).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)), overall };
}
