import Link from "next/link";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { ReceiptText, Search } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatMoney } from "@/lib/money";
import { categoryEmoji } from "@/lib/categories";
import { Empty, List, PageHeader, SectionTitle, rowClass } from "@/components/ui";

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
      <div className="flex flex-col gap-7 p-4">
        <form role="search" className="relative">
          <label htmlFor="q" className="sr-only">
            Search receipts
          </label>
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input id="q" name="q" type="search" defaultValue={q} placeholder="Restaurant or dish, e.g. biryani" className="field h-12 w-full pl-11 pr-4" />
        </form>
        {rows.length === 0 ? (
          <Empty icon={<ReceiptText size={24} />} title={q ? `Nothing matches “${q}”` : "No receipts yet"}>
            {q ? "Try a restaurant name or a single dish." : "Every bill you split is kept here, searchable by restaurant and dish."}
          </Empty>
        ) : (
          <section className="flex flex-col gap-2.5">
            <SectionTitle>{q ? `${rows.length} result${rows.length === 1 ? "" : "s"}` : "All receipts"}</SectionTitle>
            <List>
              {rows.map((e) => (
                <Link key={e.id} href={`/expenses/${e.id}`} className={rowClass}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chip text-lg">{e.splitMode === "bill" ? "🧾" : categoryEmoji(e.category)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{e.description}</p>
                    <p className="text-xs text-muted">{e.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</p>
                  </div>
                  <span className="money shrink-0 font-medium">{formatMoney(e.amount)}</span>
                </Link>
              ))}
            </List>
          </section>
        )}
      </div>
    </>
  );
}
