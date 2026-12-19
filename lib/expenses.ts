import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db, schema } from "./db";
import { logActivity } from "./activity";
import { autoCategory } from "./categories";
import { allocate, formatMoney, toPaise } from "./money";

export interface ExpenseInput {
  groupId: string;
  description: string;
  amount: string;
  paidBy: string; // member id
  mode: "equal" | "exact" | "percent" | "shares";
  members: string[]; // member ids included
  values: Record<string, string>; // per member: exact rupees, percent or shares
}

/** Shared by the add-expense form and the recurring-expense cron. */
export async function createGroupExpense(input: ExpenseInput, actor: { id: string; name: string }, note = "added") {
  const amount = toPaise(input.amount);
  if (!input.description.trim()) return { error: "Add a description." };
  if (amount <= 0) return { error: "Enter an amount." };
  const ids = input.members;
  if (!ids.length) return { error: "Pick at least one person." };
  let owed: number[];
  if (input.mode === "equal") owed = allocate(amount, ids.map(() => 1));
  else if (input.mode === "exact") {
    owed = ids.map((id) => toPaise(input.values[id] ?? "0"));
    const sum = owed.reduce((a, b) => a + b, 0);
    if (sum !== amount) return { error: `Amounts add up to ${formatMoney(sum)}, not ${formatMoney(amount)}.` };
  } else if (input.mode === "percent") {
    const pcts = ids.map((id) => parseFloat(input.values[id] ?? "0") || 0);
    const sum = pcts.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 100) > 0.01) return { error: `Percentages add up to ${sum}%, not 100%.` };
    owed = allocate(amount, pcts);
  } else {
    const sh = ids.map((id) => parseFloat(input.values[id] ?? "0") || 0);
    if (sh.reduce((a, b) => a + b, 0) <= 0) return { error: "Give at least one person a share." };
    owed = allocate(amount, sh);
  }
  const members = await db.select().from(schema.groupMembers).where(eq(schema.groupMembers.groupId, input.groupId));
  const valid = new Set(members.map((m) => m.id));
  if (!valid.has(input.paidBy) || ids.some((id) => !valid.has(id))) return { error: "Someone in this expense has left the group." };
  const involved = new Set([...ids, input.paidBy]);
  const expenseId = nanoid();
  const description = input.description.trim().slice(0, 80);
  await db.insert(schema.expenses).values({ id: expenseId, groupId: input.groupId, description, amount, category: autoCategory(description), splitMode: input.mode, createdBy: actor.id });
  const shares = members
    .filter((m) => involved.has(m.id))
    .map((m) => ({
      id: nanoid(),
      expenseId,
      memberId: m.id,
      userId: m.userId,
      name: m.name,
      paid: m.id === input.paidBy ? amount : 0,
      owed: ids.includes(m.id) ? owed[ids.indexOf(m.id)] : 0,
    }));
  await db.insert(schema.expenseShares).values(shares);
  await logActivity({
    actorId: actor.id,
    actorName: actor.name,
    groupId: input.groupId,
    expenseId,
    kind: "expense_added",
    summary: `${note} “${description}” (${formatMoney(amount)})`,
    audience: members.map((m) => m.userId),
    amounts: Object.fromEntries(shares.filter((s) => s.userId).map((s) => [s.userId!, s.paid - s.owed])),
  });
  return { error: null as string | null, id: expenseId };
}
