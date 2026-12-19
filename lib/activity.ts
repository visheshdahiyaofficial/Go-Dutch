import { nanoid } from "nanoid";
import { db, schema } from "./db";

export async function logActivity(a: {
  actorId: string | null;
  actorName: string;
  groupId?: string | null;
  expenseId?: string | null;
  kind: string;
  summary: string;
  audience: (string | null | undefined)[];
  amounts?: Record<string, number>;
}) {
  const audience = [...new Set(a.audience.filter((x): x is string => Boolean(x)))];
  if (!audience.length) return;
  await db.insert(schema.activity).values({
    id: nanoid(),
    actorId: a.actorId,
    actorName: a.actorName,
    groupId: a.groupId ?? null,
    expenseId: a.expenseId ?? null,
    kind: a.kind,
    summary: a.summary,
    audience,
    amounts: a.amounts ?? {},
  });
}
