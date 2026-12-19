import Link from "next/link";
import { Activity as ActivityIcon, HandCoins, ReceiptText, Trash2, UserPlus } from "lucide-react";
import { myActivity } from "@/app/actions/groups";
import { requireUser } from "@/lib/session";
import { formatMoney } from "@/lib/money";
import { Avatar, Empty, List, PageHeader, SectionTitle, rowClass } from "@/components/ui";
import { LinkTabs } from "@/components/link-tabs";

const FILTERS = [
  { value: "all", label: "All", href: "/activity?f=all" },
  { value: "bills", label: "Bills", href: "/activity?f=bills" },
  { value: "payments", label: "Payments", href: "/activity?f=payments" },
];

const KIND_ICON: Record<string, typeof ReceiptText> = { bill_split: ReceiptText, expense_added: ReceiptText, expense_deleted: Trash2, settlement: HandCoins, member_joined: UserPlus };

const tz = { timeZone: "Asia/Kolkata" } as const;
function dayKey(d: Date) {
  return d.toLocaleDateString("en-CA", tz);
}
function dayLabel(d: Date) {
  const now = new Date();
  const key = dayKey(d);
  if (key === dayKey(now)) return "Today";
  if (key === dayKey(new Date(now.getTime() - 864e5))) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", ...tz });
}

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const u = await requireUser("/activity");
  const sp = await searchParams;
  const filter = (FILTERS.find((f) => f.value === sp.f)?.value ?? "all") as "all" | "bills" | "payments";
  const items = await myActivity(filter);
  const days = new Map<string, { label: string; list: typeof items }>();
  for (const a of items) {
    const k = dayKey(a.createdAt);
    if (!days.has(k)) days.set(k, { label: dayLabel(a.createdAt), list: [] });
    days.get(k)!.list.push(a);
  }
  return (
    <>
      <PageHeader title="Activity" />
      <div className="flex flex-col gap-7 p-4">
        <LinkTabs label="Filter" value={filter} options={FILTERS} />
        {items.length === 0 && (
          <Empty icon={<ActivityIcon size={24} />} title={filter === "payments" ? "No payments yet" : filter === "bills" ? "No bills yet" : "Nothing here yet"}>
            Splits, expenses and payments from you and your groups show up here.
          </Empty>
        )}
        {[...days.entries()].map(([k, { label, list }]) => (
          <section key={k} className="flex flex-col gap-2.5">
            <SectionTitle>{label}</SectionTitle>
            <List>
              {list.map((a) => {
                const amt = (a.amounts as Record<string, number>)[u.id];
                const Icon = KIND_ICON[a.kind] ?? ReceiptText;
                const body = (
                  <>
                    <span className="relative shrink-0">
                      <Avatar name={a.actorName} size={38} />
                      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-card text-muted shadow-card">
                        <Icon size={11} />
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-snug">
                        <span className="font-medium">{a.actorId === u.id ? "You" : a.actorName}</span> <span className="text-muted">{a.summary}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{a.createdAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", ...tz })}</p>
                    </div>
                    {amt != null && amt !== 0 && (
                      <span className={`shrink-0 text-right text-sm font-semibold tabular ${amt > 0 ? "text-owed" : "text-owe"}`}>
                        {amt > 0 ? "+" : "−"}
                        {formatMoney(Math.abs(amt))}
                      </span>
                    )}
                  </>
                );
                return a.expenseId ? (
                  <Link key={a.id} href={`/expenses/${a.expenseId}`} className={`${rowClass} !items-start`}>
                    {body}
                  </Link>
                ) : (
                  <div key={a.id} className="flex items-start gap-3 px-4 py-3.5">
                    {body}
                  </div>
                );
              })}
            </List>
          </section>
        ))}
      </div>
    </>
  );
}
