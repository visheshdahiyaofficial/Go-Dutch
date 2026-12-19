import { and, eq, gte, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatMoney } from "@/lib/money";
import { categoryEmoji } from "@/lib/categories";
import { Card, Empty, PageHeader } from "@/components/ui";

function Bars({ rows, label }: { rows: { key: string; label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="flex flex-col gap-2.5" aria-label={label}>
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm" title={`${r.label}: ${formatMoney(r.value)}`}>
          <span className="truncate text-ink">{r.label}</span>
          <span className="h-3 rounded-r-[4px] bg-brand" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          <span className="tabular font-semibold text-ink">{formatMoney(r.value)}</span>
        </div>
      ))}
    </figure>
  );
}

export default async function Insights() {
  const u = await requireUser("/insights");
  const since = new Date();
  since.setMonth(since.getMonth() - 5, 1);
  since.setHours(0, 0, 0, 0);
  const rows = await db
    .select({ owed: schema.expenseShares.owed, category: schema.expenses.category, date: schema.expenses.date })
    .from(schema.expenseShares)
    .innerJoin(schema.expenses, eq(schema.expenses.id, schema.expenseShares.expenseId))
    .where(and(eq(schema.expenseShares.userId, u.id), eq(schema.expenses.kind, "expense"), isNull(schema.expenses.deletedAt), gte(schema.expenses.date, since)));

  const byCat = new Map<string, number>();
  const byMonth = new Map<string, number>();
  for (let i = 0; i < 6; i++) {
    const d = new Date(since);
    d.setMonth(since.getMonth() + i);
    byMonth.set(d.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "Asia/Kolkata" }), 0);
  }
  let total = 0;
  for (const r of rows) {
    total += r.owed;
    byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.owed);
    const k = r.date.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "Asia/Kolkata" });
    byMonth.set(k, (byMonth.get(k) ?? 0) + r.owed);
  }
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ key: c, label: `${categoryEmoji(c)} ${c[0].toUpperCase()}${c.slice(1)}`, value: v }));
  const months = [...byMonth.entries()].map(([m, v]) => ({ key: m, label: m, value: v }));

  return (
    <>
      <PageHeader title="Spending insights" back="/account" />
      <div className="flex flex-col gap-4 p-4">
        <Card>
          <p className="text-sm text-muted">Your share of spending, last 6 months</p>
          <p className="text-3xl font-extrabold tabular">{formatMoney(total)}</p>
        </Card>
        {rows.length === 0 ? (
          <Empty title="No spending yet">Split a bill or add an expense to see where your money goes.</Empty>
        ) : (
          <>
            <Card className="flex flex-col gap-3">
              <h2 className="font-bold">By category</h2>
              <Bars rows={cats} label="Your share of spending by category" />
            </Card>
            <Card className="flex flex-col gap-3">
              <h2 className="font-bold">By month</h2>
              <Bars rows={months} label="Your share of spending by month" />
            </Card>
          </>
        )}
      </div>
    </>
  );
}
