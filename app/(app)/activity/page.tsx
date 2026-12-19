import Link from "next/link";
import { myActivity } from "@/app/actions/groups";
import { requireUser } from "@/lib/session";
import { formatMoney } from "@/lib/money";
import { Avatar, Card, Empty, PageHeader } from "@/components/ui";

const FILTERS = [
  ["all", "All"],
  ["bills", "Bills"],
  ["payments", "Payments"],
] as const;

function when(d: Date) {
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const u = await requireUser("/activity");
  const sp = await searchParams;
  const filter = (FILTERS.find(([f]) => f === sp.f)?.[0] ?? "all") as "all" | "bills" | "payments";
  const items = await myActivity(filter);
  return (
    <>
      <PageHeader title="Activity" />
      <div className="flex gap-2 px-4 pt-3">
        {FILTERS.map(([f, l]) => (
          <Link key={f} href={`/activity?f=${f}`} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${filter === f ? "bg-ink text-bg" : "bg-chip text-muted"}`}>{l}</Link>
        ))}
      </div>
      <div className="flex flex-col gap-2 p-4">
        {items.length === 0 && <Empty title="Nothing here yet">Splits, expenses and payments you and your groups make show up here.</Empty>}
        {items.map((a) => {
          const amt = (a.amounts as Record<string, number>)[u.id];
          const body = (
            <Card className="flex items-start gap-3 !p-3">
              <Avatar name={a.actorName} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-sm"><b>{a.actorId === u.id ? "You" : a.actorName}</b> {a.summary}</p>
                {amt != null && amt !== 0 && (
                  <p className={`text-sm font-bold ${amt > 0 ? "text-owed" : "text-owe"}`}>{amt > 0 ? `You get back ${formatMoney(amt)}` : `You owe ${formatMoney(-amt)}`}</p>
                )}
                <p className="text-xs text-muted">{when(a.createdAt)}</p>
              </div>
            </Card>
          );
          return a.expenseId ? <Link key={a.id} href={`/expenses/${a.expenseId}`}>{body}</Link> : <div key={a.id}>{body}</div>;
        })}
      </div>
    </>
  );
}
