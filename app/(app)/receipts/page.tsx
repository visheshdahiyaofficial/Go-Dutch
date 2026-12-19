import Link from "next/link";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatMoney } from "@/lib/money";
import { categoryEmoji } from "@/lib/categories";
import { Card, Empty, PageHeader } from "@/components/ui";

export default async function Receipts({ searchParams }: PageProps<"/receipts">) {
  const u = await requireUser("/receipts");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const rows = await db
    .selectDistinct({ id: schema.expenses.id, description: schema.expenses.description, amount: schema.expenses.amount, date: schema.expenses.date, category: schema.expenses.category, splitMode: schema.expenses.splitMode })
    .from(schema.expenses)
    .innerJoin(schema.expenseShares, and(eq(schema.expenseShares.expenseId, schema.expenses.id), eq(schema.expenseShares.userId, u.id)))
    .leftJoin(schema.bills, eq(schema.bills.id, schema.expenses.billId))
    .where(
      and(
        eq(schema.expenses.kind, "expense"),
        isNull(schema.expenses.deletedAt),
        q ? or(ilike(schema.expenses.description, like), sql`${schema.bills.bill}::text ilike ${like}`) : undefined,
      ),
    )
    .orderBy(desc(schema.expenses.date))
    .limit(100);

  return (
    <>
      <PageHeader title="Receipt vault" back="/account" />
      <div className="flex flex-col gap-3 p-4">
        <form className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="Search a restaurant or dish, e.g. biryani" className="h-12 flex-1 rounded-2xl border border-line bg-card px-4 text-[16px] outline-none focus:border-brand" />
        </form>
        {rows.length === 0 && <Empty title={q ? `Nothing matches “${q}”` : "No receipts yet"}>Every bill you split is kept here, searchable by restaurant and dish.</Empty>}
        {rows.map((e) => (
          <Link key={e.id} href={`/expenses/${e.id}`}>
            <Card className="flex items-center gap-3 !p-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-chip text-lg">{e.splitMode === "bill" ? "🧾" : categoryEmoji(e.category)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{e.description}</p>
                <p className="text-xs text-muted">{e.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</p>
              </div>
              <span className="font-bold tabular">{formatMoney(e.amount)}</span>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
