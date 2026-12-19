import { and, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export interface Contact {
  key: string;
  name: string;
  upiId: string | null;
  userId: string | null;
  from: "group" | "friend";
}

/**
 * People the signed-in user can add to a split in one tap: members of the bill's group first,
 * then friends and anyone they share a group with. Server-only (called from the split page).
 */
export async function splitContacts(meId: string, groupId: string | null): Promise<Contact[]> {
  const out: Contact[] = [];
  const seenUsers = new Set<string>([meId]);

  if (groupId) {
    const members = await db
      .select({ id: schema.groupMembers.id, name: schema.groupMembers.name, upiId: schema.groupMembers.upiId, userId: schema.groupMembers.userId })
      .from(schema.groupMembers)
      .where(eq(schema.groupMembers.groupId, groupId));
    if (members.some((m) => m.userId === meId)) {
      for (const m of members) {
        if (m.userId && seenUsers.has(m.userId)) continue;
        if (m.userId) seenUsers.add(m.userId);
        out.push({ key: `m:${m.id}`, name: m.name, upiId: m.upiId, userId: m.userId, from: "group" });
      }
    }
  }

  const [friendRows, myGroups] = await Promise.all([
    db.select({ id: schema.friendships.friendId }).from(schema.friendships).where(eq(schema.friendships.userId, meId)),
    db.select({ groupId: schema.groupMembers.groupId }).from(schema.groupMembers).where(eq(schema.groupMembers.userId, meId)),
  ]);
  const coMembers = myGroups.length
    ? await db
        .selectDistinct({ userId: schema.groupMembers.userId })
        .from(schema.groupMembers)
        .where(and(inArray(schema.groupMembers.groupId, myGroups.map((g) => g.groupId)), isNotNull(schema.groupMembers.userId), ne(schema.groupMembers.userId, meId)))
    : [];
  const ids = [...new Set([...friendRows.map((f) => f.id), ...coMembers.map((c) => c.userId!)])].filter((id) => !seenUsers.has(id));
  if (ids.length) {
    const users = await db.select({ id: schema.user.id, name: schema.user.name, upiId: schema.user.upiId }).from(schema.user).where(inArray(schema.user.id, ids));
    users.sort((a, b) => a.name.localeCompare(b.name));
    for (const u of users) out.push({ key: `u:${u.id}`, name: u.name, upiId: u.upiId, userId: u.id, from: "friend" });
  }
  return out.slice(0, 40);
}
