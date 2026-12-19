import { and, eq, gte, isNull } from "drizzle-orm";
import { BarChart3 } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatMoney } from "@/lib/money";
import { categoryEmoji } from "@/lib/categories";
import { Card, Empty, Hero, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { AnimatedMoney } from "@/components/motion";

type Row = { key: string; label: string; value: number };

/** Ranked horizontal bars: the label, a thin bar from a shared baseline, and the value. */
function CategoryBars({ rows }: { rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((a, r) => a + r.value, 0) || 1;
  return (
    <ul className="flex flex-col gap-3.5" aria-label="Your share of spending by category">
      {rows.map((r, i) => (
        <li key={r.key} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium">{r.label}</span>
            <span className="shrink-0 tabular">
              <span className="font-semibold">{formatMoney(r.value)}</span> <span className="text-muted">· {Math.round((r.value / total) * 100)}%</span>
            </span>
          </div>
          <span className="block h-2 overflow-hidden rounded-full bg-chip">
            <span className="grow-x block h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, animationDelay: `${i * 60}ms` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Six months as columns: change over time reads left to right. */
function MonthColumns({ rows }: { rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const peak = rows.reduce((a, r) => (r.value > a.value ? r : a), rows[0]);
  return (
    <figure aria-label="Your share of spending by month">
      <div className="flex h-40 items-end gap-2 border-b border-line">
        {rows.map((r, i) => {
          const last = i === rows.length - 1;
          const showLabel = r.value > 0 && (last || r.key === peak.key);
          return (
            <div key={r.key} className="group relative flex h-full flex-1 flex-col items-center justify-end" title={`${r.label}: ${formatMoney(r.value)}`}>
              {showLabel && <span className="mb-1 whitespace-nowrap text-[11px] font-semibold tabular">{formatMoney(r.value).replace(/\.00$/, "")}</span>}
              <span
                className={`grow-y block w-full max-w-10 rounded-t-[4px] transition-opacity group-hover:opacity-80 ${last ? "bg-brand" : "bg-ink/20 dark:bg-ink/25"}`}
                style={{ height: `${r.value ? Math.max(3, (r.value / max) * 100) : 0}%`, animationDelay: `${i * 50}ms` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2">
        {rows.map((r) => (
          <span key={r.key} className="flex-1 text-center text-[11px] text-muted">
            {r.label.split(" ")[0]}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Your share by month</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{r.label}</th>
              <td>{formatMoney(r.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
  const top = cats[0];

  return (
    <>
      <PageHeader title="Spending insights" back="/account" />
      <div className="flex flex-col gap-7 p-4">
        <Hero label="Your share, last 6 months" sub={top ? `Most of it on ${top.label.split(" ").slice(1).join(" ").toLowerCase()}: ${Math.round((top.value / (total || 1)) * 100)}%` : undefined}>
          <AnimatedMoney value={total} countUp />
        </Hero>
        {rows.length === 0 ? (
          <Empty icon={<BarChart3 size={24} />} title="No spending yet" action={<LinkButton href="/split/new">Split a bill</LinkButton>}>
            Split a bill or add an expense to see where your money goes.
          </Empty>
        ) : (
          <>
            <section className="flex flex-col gap-2.5">
              <SectionTitle>By month</SectionTitle>
              <Card>
                <MonthColumns rows={months} />
              </Card>
            </section>
            <section className="flex flex-col gap-2.5">
              <SectionTitle>By category</SectionTitle>
              <Card>
                <CategoryBars rows={cats} />
              </Card>
            </section>
          </>
        )}
      </div>
    </>
  );
}
