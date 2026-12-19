import { and, desc, ne, sql } from "drizzle-orm";
import { TabBar } from "@/components/tab-bar";
import { getSession } from "@/lib/auth";
import { db, schema } from "@/lib/db";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const s = await getSession();
  let latest: string | null = null;
  if (s) {
    // Newest thing someone else did that involves you, for the Activity tab's unread dot.
    const [row] = await db
      .select({ at: schema.activity.createdAt })
      .from(schema.activity)
      .where(and(sql`${s.user.id} = any(${schema.activity.audience})`, ne(schema.activity.actorId, s.user.id)))
      .orderBy(desc(schema.activity.createdAt))
      .limit(1);
    latest = row?.at.toISOString() ?? null;
  }
  return (
    <>
      <main className="flex flex-1 flex-col pb-20">{children}</main>
      <TabBar latest={latest} />
    </>
  );
}
