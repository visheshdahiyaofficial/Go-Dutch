"use server";

import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { autoCategory } from "@/lib/categories";
import { allocate, formatMoney, toPaise } from "@/lib/money";

async function me() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s.user as typeof s.user & { upiId?: string | null; phone?: string | null; username?: string | null };
}

export async function listMyGroups() {
  const s = await getSession();
  if (!s) return [];
  return db
    .select({ id: schema.groups.id, name: schema.groups.name, type: schema.groups.type, emoji: schema.groups.emoji, createdAt: schema.groups.createdAt })
    .from(schema.groups)
    .innerJoin(schema.groupMembers, eq(schema.groupMembers.groupId, schema.groups.id))
    .where(eq(schema.groupMembers.userId, s.user.id))
    .orderBy(desc(schema.groups.createdAt));
}

export async function createGroup(form: FormData) {
  const u = await me();
  const name = String(form.get("name") ?? "").trim().slice(0, 60);
  const type = String(form.get("type") ?? "other");
  if (!name) return;
  const id = nanoid();
  const emoji = { trip: "✈️", home: "🏠", office: "💼", couple: "❤️" }[type] ?? "🍽️";
  await db.insert(schema.groups).values({ id, name, type, emoji, inviteToken: nanoid(10), createdBy: u.id });
  await db.insert(schema.groupMembers).values({ id: nanoid(), groupId: id, userId: u.id, name: u.name, upiId: u.upiId ?? null });
  const extra = String(form.get("members") ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
  for (const n of extra) await addMemberByName(id, n, false).catch(() => addMemberByName(id, n.replace(/^@/, ""), false));
  await logActivity({ actorId: u.id, actorName: u.name, groupId: id, kind: "group_created", summary: `created the group “${name}”`, audience: [u.id] });
  redirect(`/groups/${id}`);
}

/** "@username" links an existing user; anything else adds a name-only member. */
async function addMemberByName(groupId: string, raw: string, log = true) {
  const u = await me();
  const handle = raw.replace(/^@/, "").toLowerCase();
  let userRow: { id: string; name: string; upiId: string | null } | undefined;
  if (raw.startsWith("@") || /^[a-z0-9_.]{3,24}$/.test(raw)) {
    [userRow] = await db.select({ id: schema.user.id, name: schema.user.name, upiId: schema.user.upiId }).from(schema.user).where(eq(schema.user.username, handle)).limit(1);
  }
  if (raw.startsWith("@") && !userRow) throw new Error(`No one is called @${handle} on Go Dutch yet.`);
  const existing = await db.select().from(schema.groupMembers).where(eq(schema.groupMembers.groupId, groupId));
  if (userRow && existing.some((m) => m.userId === userRow!.id)) return;
  if (!userRow && existing.some((m) => m.name.toLowerCase() === raw.toLowerCase())) return;
  await db.insert(schema.groupMembers).values({ id: nanoid(), groupId, userId: userRow?.id ?? null, name: userRow?.name ?? raw, upiId: userRow?.upiId ?? null });
  if (userRow && userRow.id !== u.id) {
    await db.insert(schema.friendships).values([{ userId: u.id, friendId: userRow.id }, { userId: userRow.id, friendId: u.id }]).onConflictDoNothing();
  }
  if (log) {
    const audience = existing.map((m) => m.userId).concat(userRow?.id ?? null);
    await logActivity({ actorId: u.id, actorName: u.name, groupId, kind: "member_added", summary: `added ${userRow?.name ?? raw} to the group`, audience });
  }
}

export async function addMember(groupId: string, form: FormData) {
  await assertMember(groupId);
  const raw = String(form.get("name") ?? "").trim().slice(0, 40);
  if (!raw) return { error: null };
  try {
    await addMemberByName(groupId, raw);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't add." };
  }
  revalidatePath(`/groups/${groupId}`);
  return { error: null };
}

export async function assertMember(groupId: string) {
  const u = await me();
  const [m] = await db
    .select()
    .from(schema.groupMembers)
    .where(and(eq(schema.groupMembers.groupId, groupId), eq(schema.groupMembers.userId, u.id)))
    .limit(1);
  if (!m) redirect("/groups");
  return { user: u, member: m };
}

export async function joinGroup(inviteToken: string) {
  const u = await me();
  const [g] = await db.select().from(schema.groups).where(eq(schema.groups.inviteToken, inviteToken)).limit(1);
  if (!g) redirect("/groups");
  const members = await db.select().from(schema.groupMembers).where(eq(schema.groupMembers.groupId, g.id));
  if (!members.some((m) => m.userId === u.id)) {
    // Claim a name-only member with the same name, so past expenses follow the person.
    const placeholder = members.find((m) => !m.userId && m.name.toLowerCase() === u.name.toLowerCase());
    if (placeholder) {
      await db.update(schema.groupMembers).set({ userId: u.id, upiId: u.upiId ?? placeholder.upiId }).where(eq(schema.groupMembers.id, placeholder.id));
      await db.update(schema.expenseShares).set({ userId: u.id }).where(eq(schema.expenseShares.memberId, placeholder.id));
    } else {
      await db.insert(schema.groupMembers).values({ id: nanoid(), groupId: g.id, userId: u.id, name: u.name, upiId: u.upiId ?? null });
    }
    for (const m of members) if (m.userId && m.userId !== u.id)
      await db.insert(schema.friendships).values([{ userId: u.id, friendId: m.userId }, { userId: m.userId, friendId: u.id }]).onConflictDoNothing();
    await logActivity({ actorId: u.id, actorName: u.name, groupId: g.id, kind: "member_joined", summary: `joined “${g.name}”`, audience: [...members.map((m) => m.userId), u.id] });
  }
  redirect(`/groups/${g.id}`);
}

export type SplitMode = "equal" | "exact" | "percent" | "shares";

/** Manual expense in a group: equal / exact amounts / percentages / shares. */
export async function addExpense(input: {
  groupId: string;
  description: string;
  amount: string;
  paidBy: string; // member id
  mode: SplitMode;
  members: string[]; // member ids included
  values: Record<string, string>; // per member: exact rupees, percent or shares
}) {
  const { user: u } = await assertMember(input.groupId);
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
  const involved = new Set([...ids, input.paidBy]);
  const expenseId = nanoid();
  const description = input.description.trim().slice(0, 80);
  await db.insert(schema.expenses).values({ id: expenseId, groupId: input.groupId, description, amount, category: autoCategory(description), splitMode: input.mode, createdBy: u.id });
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
    actorId: u.id,
    actorName: u.name,
    groupId: input.groupId,
    expenseId,
    kind: "expense_added",
    summary: `added “${description}” (${formatMoney(amount)})`,
    audience: members.map((m) => m.userId),
    amounts: Object.fromEntries(shares.filter((s) => s.userId).map((s) => [s.userId!, s.paid - s.owed])),
  });
  revalidatePath(`/groups/${input.groupId}`);
  return { error: null, id: expenseId };
}

/** Record a payment. Payments made to you are confirmed at once; others wait for the payee to confirm. */
export async function recordSettlement(groupId: string, fromMember: string, toMember: string, amountPaise: number, method: "upi" | "cash") {
  const { user: u, member: mine } = await assertMember(groupId);
  const members = await db.select().from(schema.groupMembers).where(eq(schema.groupMembers.groupId, groupId));
  const from = members.find((m) => m.id === fromMember);
  const to = members.find((m) => m.id === toMember);
  if (!from || !to || amountPaise <= 0) return;
  const confirmed = to.id === mine.id || !to.userId;
  const expenseId = nanoid();
  await db.insert(schema.expenses).values({
    id: expenseId,
    groupId,
    kind: "settlement",
    description: `${from.name} paid ${to.name}`,
    amount: amountPaise,
    category: "settlement",
    status: confirmed ? "confirmed" : "pending",
    method,
    createdBy: u.id,
  });
  await db.insert(schema.expenseShares).values([
    { id: nanoid(), expenseId, memberId: from.id, userId: from.userId, name: from.name, paid: amountPaise, owed: 0 },
    { id: nanoid(), expenseId, memberId: to.id, userId: to.userId, name: to.name, paid: 0, owed: amountPaise },
  ]);
  await logActivity({
    actorId: u.id,
    actorName: u.name,
    groupId,
    expenseId,
    kind: "settlement",
    summary: confirmed ? `recorded ${from.name} paying ${to.name} ${formatMoney(amountPaise)} (${method.toUpperCase()})` : `says ${from.name} paid ${to.name} ${formatMoney(amountPaise)}. Waiting for ${to.name} to confirm.`,
    audience: members.map((m) => m.userId),
  });
  revalidatePath(`/groups/${groupId}`);
}

export async function confirmSettlement(expenseId: string) {
  const s = await getSession();
  if (!s) redirect("/login");
  const [e] = await db.select().from(schema.expenses).where(eq(schema.expenses.id, expenseId)).limit(1);
  if (!e || e.kind !== "settlement" || e.status !== "pending") return;
  const shares = await db.select().from(schema.expenseShares).where(eq(schema.expenseShares.expenseId, expenseId));
  const payee = shares.find((x) => x.owed > 0);
  if (payee?.userId !== s.user.id) return;
  await db.update(schema.expenses).set({ status: "confirmed" }).where(eq(schema.expenses.id, expenseId));
  await logActivity({ actorId: s.user.id, actorName: s.user.name, groupId: e.groupId, expenseId, kind: "settlement", summary: `confirmed receiving ${formatMoney(e.amount)}`, audience: shares.map((x) => x.userId) });
  if (e.groupId) revalidatePath(`/groups/${e.groupId}`);
  revalidatePath("/activity");
}

export async function deleteExpense(expenseId: string) {
  const s = await getSession();
  if (!s) redirect("/login");
  const [e] = await db.select().from(schema.expenses).where(eq(schema.expenses.id, expenseId)).limit(1);
  if (!e) return;
  if (e.groupId) await assertMember(e.groupId);
  else if (e.createdBy !== s.user.id) return;
  await db.update(schema.expenses).set({ deletedAt: new Date() }).where(eq(schema.expenses.id, expenseId));
  const shares = await db.select({ userId: schema.expenseShares.userId }).from(schema.expenseShares).where(eq(schema.expenseShares.expenseId, expenseId));
  await logActivity({ actorId: s.user.id, actorName: s.user.name, groupId: e.groupId, expenseId, kind: "expense_deleted", summary: `deleted “${e.description}”`, audience: shares.map((x) => x.userId) });
  redirect(e.groupId ? `/groups/${e.groupId}` : "/activity");
}

export async function addComment(expenseId: string, form: FormData) {
  const s = await getSession();
  if (!s) redirect("/login");
  const body = String(form.get("body") ?? "").trim().slice(0, 500);
  if (!body) return;
  const [e] = await db.select().from(schema.expenses).where(eq(schema.expenses.id, expenseId)).limit(1);
  if (!e) return;
  await db.insert(schema.comments).values({ id: nanoid(), expenseId, userId: s.user.id, body });
  const shares = await db.select({ userId: schema.expenseShares.userId }).from(schema.expenseShares).where(eq(schema.expenseShares.expenseId, expenseId));
  await logActivity({ actorId: s.user.id, actorName: s.user.name, groupId: e.groupId, expenseId, kind: "comment", summary: `commented on “${e.description}”: ${body.slice(0, 60)}`, audience: shares.map((x) => x.userId) });
  revalidatePath(`/expenses/${expenseId}`);
}

export async function addFriend(form: FormData) {
  const u = await me();
  const handle = String(form.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!handle) return { error: null };
  const [f] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.username, handle)).limit(1);
  if (!f) return { error: `No one is called @${handle} yet. Invite them on WhatsApp.` };
  if (f.id === u.id) return { error: "That's you!" };
  await db.insert(schema.friendships).values([{ userId: u.id, friendId: f.id }, { userId: f.id, friendId: u.id }]).onConflictDoNothing();
  revalidatePath("/friends");
  return { error: null };
}

export async function myActivity(filter: "all" | "bills" | "payments") {
  const u = await me();
  const kinds = filter === "bills" ? ["bill_split", "expense_added", "expense_deleted"] : filter === "payments" ? ["settlement"] : null;
  const where = kinds
    ? and(sql`${u.id} = any(${schema.activity.audience})`, inArray(schema.activity.kind, kinds))
    : sql`${u.id} = any(${schema.activity.audience})`;
  return db.select().from(schema.activity).where(where).orderBy(desc(schema.activity.createdAt)).limit(100);
}

export async function pendingForMe() {
  const u = await me();
  const rows = await db
    .select({ id: schema.expenses.id, description: schema.expenses.description, amount: schema.expenses.amount, groupId: schema.expenses.groupId })
    .from(schema.expenses)
    .innerJoin(schema.expenseShares, eq(schema.expenseShares.expenseId, schema.expenses.id))
    .where(and(eq(schema.expenses.kind, "settlement"), eq(schema.expenses.status, "pending"), isNull(schema.expenses.deletedAt), eq(schema.expenseShares.userId, u.id), sql`${schema.expenseShares.owed} > 0`));
  return rows;
}

export async function updateProfile(form: FormData) {
  const u = await me();
  const phone = String(form.get("phone") ?? "").trim().slice(0, 20) || null;
  const upiId = String(form.get("upiId") ?? "").trim().slice(0, 80) || null;
  const name = String(form.get("name") ?? "").trim().slice(0, 60) || u.name;
  await db.update(schema.user).set({ phone, upiId, name, updatedAt: new Date() }).where(eq(schema.user.id, u.id));
  await db.update(schema.groupMembers).set({ upiId, name }).where(eq(schema.groupMembers.userId, u.id));
  revalidatePath("/account");
}

export async function setUsername(form: FormData) {
  const u = await me();
  const username = String(form.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_.]{3,24}$/.test(username)) return { error: "Use 3–24 letters, numbers, dots or underscores." };
  const [taken] = await db.select({ id: schema.user.id }).from(schema.user).where(and(eq(schema.user.username, username), sql`${schema.user.id} <> ${u.id}`)).limit(1);
  if (taken) return { error: `@${username} is taken.` };
  const phone = String(form.get("phone") ?? "").trim().slice(0, 20) || null;
  const upiId = String(form.get("upiId") ?? "").trim().slice(0, 80) || null;
  await db.update(schema.user).set({ username, displayUsername: username, phone, upiId, updatedAt: new Date() }).where(eq(schema.user.id, u.id));
  await db.update(schema.groupMembers).set({ upiId }).where(eq(schema.groupMembers.userId, u.id));
  return { error: null };
}

void or;
