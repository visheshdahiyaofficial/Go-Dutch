"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { nanoid } from "nanoid";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import type { BillParticipant, BillState, TaggedClaim } from "@/lib/bill-state";
import { parseClaims } from "@/lib/claims/parse";
import { resolveLeftoversWithAI } from "@/lib/ai/parse-claims";
import { BudgetError } from "@/lib/ai/budget";
import { computeSplit } from "@/lib/split/engine";
import type { Bill } from "@/lib/split/types";
import { logActivity } from "@/lib/activity";
import { autoCategory } from "@/lib/categories";
import { formatMoney } from "@/lib/money";

type Row = typeof schema.bills.$inferSelect;

function toState(r: Row): BillState {
  return {
    id: r.id,
    token: r.joinToken,
    status: r.status,
    ocrSource: r.ocrSource,
    bill: r.bill as Bill,
    participants: r.participants as BillParticipant[],
    claims: r.claims as TaggedClaim[],
    transcripts: r.transcripts as Record<string, string>,
    payers: r.payers as Record<string, number>,
    tip: r.tip as BillState["tip"],
    groupId: r.groupId,
    expenseId: r.expenseId,
    createdBy: r.createdBy,
    updatedAt: r.updatedAt.toISOString(),
  };
}

async function load(token: string): Promise<Row> {
  const [row] = await db.select().from(schema.bills).where(eq(schema.bills.joinToken, token)).limit(1);
  if (!row) throw new Error("This split doesn't exist any more.");
  return row;
}

async function requester() {
  const s = await getSession();
  if (s) return { id: s.user.id, key: s.user.id, user: s.user };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  return { id: null, key: `anon:${ip}`, user: null };
}

export async function getBillState(token: string): Promise<BillState> {
  return toState(await load(token));
}

export async function createBill(input: { bill: Bill; ocrSource: string; imageHash?: string | null; groupId?: string | null }) {
  const s = await getSession();
  const me: BillParticipant = {
    id: `p_${nanoid(8)}`,
    name: s?.user.name?.split(" ")[0] || "You",
    userId: s?.user.id ?? null,
    upiId: (s?.user as { upiId?: string | null } | undefined)?.upiId ?? null,
  };
  const token = nanoid(12);
  await db.insert(schema.bills).values({
    id: nanoid(),
    createdBy: s?.user.id ?? null,
    joinToken: token,
    status: "claiming",
    ocrSource: input.ocrSource,
    bill: input.bill,
    participants: [me],
    payers: {},
    imageHash: input.imageHash ?? null,
    groupId: input.groupId ?? null,
  });
  return token;
}

export async function saveBill(
  token: string,
  patch: Partial<Pick<BillState, "bill" | "participants" | "payers" | "tip" | "groupId">> & { removed?: string[] },
): Promise<BillState> {
  const row = await load(token);
  if (row.status === "final") throw new Error("This split is already saved.");
  const update: Partial<Row> = { updatedAt: new Date() };
  if (patch.bill) update.bill = patch.bill;
  if (patch.participants) {
    // Someone may have joined from their phone (QR) after the host's screen last refreshed:
    // keep them unless the host removed them on purpose.
    const sent = new Set(patch.participants.map((p) => p.id));
    const removed = new Set(patch.removed ?? []);
    const late = (row.participants as BillParticipant[]).filter((p) => !sent.has(p.id) && !removed.has(p.id));
    update.participants = [...patch.participants, ...late];
    const ids = new Set((update.participants as BillParticipant[]).map((p) => p.id));
    update.claims = (row.claims as TaggedClaim[]).filter((c) => ids.has(c.participantId) && ids.has(c.by));
  }
  if (patch.payers) update.payers = patch.payers;
  if (patch.tip) update.tip = patch.tip;
  if (patch.groupId !== undefined) update.groupId = patch.groupId;
  if (patch.bill) {
    const itemIds = new Set(patch.bill.items.map((i) => i.id));
    update.claims = ((update.claims ?? row.claims) as TaggedClaim[]).filter((c) => itemIds.has(c.itemId));
  }
  const [r] = await db.update(schema.bills).set(update).where(eq(schema.bills.id, row.id)).returning();
  return toState(r);
}

export async function joinBill(token: string, name: string, upiId?: string): Promise<{ participantId: string }> {
  const row = await load(token);
  const clean = name.trim().slice(0, 30);
  if (!clean) throw new Error("Please enter your name.");
  const participants = row.participants as BillParticipant[];
  const existing = participants.find((p) => p.name.toLowerCase() === clean.toLowerCase());
  if (existing) return { participantId: existing.id };
  const s = await getSession();
  const p: BillParticipant = { id: `p_${nanoid(8)}`, name: clean, upiId: upiId?.trim() || null, userId: s?.user.id ?? null, guest: !s };
  await db.update(schema.bills).set({ participants: [...participants, p], updatedAt: new Date() }).where(eq(schema.bills.id, row.id));
  return { participantId: p.id };
}

/**
 * A voice note: rules parser first ($0); only phrases it can't place go to one Haiku call.
 */
export async function addVoiceNote(token: string, participantId: string, transcript: string) {
  const row = await load(token);
  const bill = row.bill as Bill;
  const participants = row.participants as BillParticipant[];
  if (!participants.some((p) => p.id === participantId)) throw new Error("Unknown person.");
  const items = bill.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty }));
  const people = participants.map((p) => ({ id: p.id, name: p.name }));

  const parsed = parseClaims(transcript, items, people, participantId);
  let claims = parsed.claims;
  let unresolved: string[] = [];
  let usedAI = false;
  let aiNote: string | null = null;
  if (parsed.leftovers.length) {
    try {
      const who = await requester();
      const ai = await resolveLeftoversWithAI(
        parsed.leftovers.map((phrase) => ({ participantId, phrase })),
        items,
        people,
        who.key,
      );
      claims = [...claims, ...ai.claims];
      unresolved = ai.unresolved;
      usedAI = ai.source === "ai";
    } catch (e) {
      unresolved = parsed.leftovers;
      aiNote = e instanceof BudgetError ? e.message : "Couldn't reach the AI. Tap the items instead.";
    }
  }
  const tagged: TaggedClaim[] = claims.map((c) => ({ ...c, by: participantId, src: "voice" as const }));
  // Re-read to avoid clobbering concurrent guests.
  const fresh = await load(token);
  const voiced = new Set(tagged.map((c) => `${c.participantId}:${c.itemId}`));
  // Replace this person's earlier voice claims; keep their taps unless the new note covers the same item.
  const kept = (fresh.claims as TaggedClaim[]).filter(
    (c) => !(c.by === participantId && (c.src === "voice" || voiced.has(`${c.participantId}:${c.itemId}`))),
  );
  await db
    .update(schema.bills)
    .set({
      claims: [...kept, ...tagged],
      transcripts: { ...(fresh.transcripts as Record<string, string>), [participantId]: transcript },
      updatedAt: new Date(),
    })
    .where(eq(schema.bills.id, row.id));
  return {
    matched: claims.map((c) => ({ itemId: c.itemId, name: bill.items.find((i) => i.id === c.itemId)?.name ?? "", fraction: c.fraction, participantId: c.participantId })),
    unresolved,
    usedAI,
    aiNote,
  };
}

/** Tap-to-claim: toggles a person's share of an item. */
export async function toggleClaim(token: string, participantId: string, itemId: string) {
  const row = await load(token);
  const claims = row.claims as TaggedClaim[];
  const has = claims.some((c) => c.participantId === participantId && c.itemId === itemId);
  const next = has
    ? claims.filter((c) => !(c.participantId === participantId && c.itemId === itemId))
    : [...claims, { participantId, itemId, fraction: null, by: participantId, src: "tap" as const }];
  await db.update(schema.bills).set({ claims: next, updatedAt: new Date() }).where(eq(schema.bills.id, row.id));
  return { ok: true };
}

/** Give every unclaimed item to everyone equally. */
export async function shareUnclaimed(token: string) {
  const row = await load(token);
  const bill = row.bill as Bill;
  const claims = row.claims as TaggedClaim[];
  const participants = row.participants as BillParticipant[];
  const claimed = new Set(claims.map((c) => c.itemId));
  const add: TaggedClaim[] = [];
  for (const it of bill.items) if (!claimed.has(it.id)) for (const p of participants) add.push({ participantId: p.id, itemId: it.id, fraction: null, by: p.id });
  await db.update(schema.bills).set({ claims: [...claims, ...add], updatedAt: new Date() }).where(eq(schema.bills.id, row.id));
}

/** Save the split as an expense (optionally in a group) so it shows up in balances and activity. */
export async function finalizeBill(token: string, groupId: string | null) {
  const s = await getSession();
  if (!s) throw new Error("Sign in to save this split.");
  const row = await load(token);
  if (row.expenseId) return { expenseId: row.expenseId, groupId: row.groupId };
  const state = toState(row);
  const split = computeSplit(state.bill, state.participants, state.claims, state.tip);
  const payers = Object.keys(state.payers).length ? state.payers : { [state.participants[0].id]: split.grandTotal };

  // Map participants to group members (create members for new names).
  const memberOf = new Map<string, string>();
  if (groupId) {
    const members = await db.select().from(schema.groupMembers).where(eq(schema.groupMembers.groupId, groupId));
    if (!members.some((m) => m.userId === s.user.id)) throw new Error("You're not in that group.");
    for (const p of state.participants) {
      const m =
        members.find((m) => p.userId && m.userId === p.userId) ??
        (p.id === state.participants[0].id ? members.find((m) => m.userId === s.user.id) : undefined) ??
        members.find((m) => m.name.toLowerCase() === p.name.toLowerCase());
      if (m) memberOf.set(p.id, m.id);
      else {
        const id = nanoid();
        await db.insert(schema.groupMembers).values({ id, groupId, name: p.name, upiId: p.upiId ?? null, userId: p.userId ?? null });
        memberOf.set(p.id, id);
      }
    }
  }
  const memberUser = new Map<string, string | null>();
  if (groupId) {
    const members = await db.select().from(schema.groupMembers).where(eq(schema.groupMembers.groupId, groupId));
    for (const m of members) memberUser.set(m.id, m.userId);
  }

  const expenseId = nanoid();
  const description = state.bill.restaurant ? `${state.bill.restaurant}` : "Restaurant bill";
  await db.insert(schema.expenses).values({
    id: expenseId,
    groupId,
    description,
    amount: split.grandTotal,
    category: "food",
    splitMode: "bill",
    billId: row.id,
    createdBy: s.user.id,
  });
  const first = state.participants[0];
  const shares = split.people.map((p) => {
    const part = state.participants.find((x) => x.id === p.participantId)!;
    const memberId = memberOf.get(part.id) ?? null;
    const userId = part.userId ?? (part.id === first.id ? s.user.id : null) ?? (memberId ? memberUser.get(memberId) ?? null : null);
    return { id: nanoid(), expenseId, memberId, userId, name: part.name, paid: payers[part.id] ?? 0, owed: p.total };
  });
  await db.insert(schema.expenseShares).values(shares);
  await db.update(schema.bills).set({ status: "final", expenseId, groupId, updatedAt: new Date() }).where(eq(schema.bills.id, row.id));

  let audience = shares.map((x) => x.userId);
  if (groupId) {
    const members = await db.select({ userId: schema.groupMembers.userId }).from(schema.groupMembers).where(eq(schema.groupMembers.groupId, groupId));
    audience = [...audience, ...members.map((m) => m.userId)];
  }
  await logActivity({
    actorId: s.user.id,
    actorName: s.user.name,
    groupId,
    expenseId,
    kind: "bill_split",
    summary: `split ${description} (${formatMoney(split.grandTotal)}) between ${state.participants.map((p) => p.name).join(", ")}`,
    audience,
    amounts: Object.fromEntries(shares.filter((x) => x.userId).map((x) => [x.userId!, x.paid - x.owed])),
  });
  void autoCategory;
  return { expenseId, groupId };
}
