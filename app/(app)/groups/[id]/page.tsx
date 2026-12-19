import Link from "next/link";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ScanLine } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { assertMember } from "@/app/actions/groups";
import { groupBalances } from "@/lib/balances";
import { simplifyDebts } from "@/lib/split/simplify";
import { formatMoney } from "@/lib/money";
import { categoryEmoji } from "@/lib/categories";
import { whatsappLink } from "@/lib/upi";
import { Avatar, Card, LinkButton, PageHeader } from "@/components/ui";
import { GroupActions } from "@/components/group-actions";
import { StopRecurring } from "@/components/stop-recurring";

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const { id } = await params;
  const u = await requireUser(`/groups/${id}`);
  const [group] = await db.select().from(schema.groups).where(eq(schema.groups.id, id)).limit(1);
  if (!group) notFound();
  const { member: me } = await assertMember(id);
  const members = await db.select().from(schema.groupMembers).where(eq(schema.groupMembers.groupId, id));
  const userIds = members.map((m) => m.userId).filter((x): x is string => Boolean(x));
  const phones = userIds.length ? await db.select({ id: schema.user.id, phone: schema.user.phone }).from(schema.user).where(inArray(schema.user.id, userIds)) : [];
  const phoneOf = new Map(phones.map((p) => [p.id, p.phone]));
  const bal = await groupBalances(id);
  const transfers = simplifyDebts(Object.fromEntries(members.map((m) => [m.id, bal.get(m.id) ?? 0])));
  const expenses = await db
    .select()
    .from(schema.expenses)
    .where(and(eq(schema.expenses.groupId, id), isNull(schema.expenses.deletedAt)))
    .orderBy(desc(schema.expenses.date))
    .limit(200);
  const shares = expenses.length
    ? await db.select().from(schema.expenseShares).where(and(inArray(schema.expenseShares.expenseId, expenses.map((e) => e.id)), eq(schema.expenseShares.memberId, me.id)))
    : [];
  const recurring = await db
    .select()
    .from(schema.recurringRules)
    .where(and(eq(schema.recurringRules.groupId, id), eq(schema.recurringRules.active, true)));
  const myShare = new Map(shares.map((s) => [s.expenseId, s.paid - s.owed]));
  const nameOf = (mid: string) => members.find((m) => m.id === mid)?.name ?? "?";
  const myBal = bal.get(me.id) ?? 0;
  const byMonth = new Map<string, typeof expenses>();
  for (const e of expenses) {
    const k = e.date.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
    byMonth.set(k, [...(byMonth.get(k) ?? []), e]);
  }
  const invite = `/join/${group.inviteToken}`;

  return (
    <>
      <PageHeader title={`${group.emoji ?? ""} ${group.name}`} back="/groups" />
      <div className="flex flex-col gap-4 p-4">
        <Card className="bg-deep text-white !border-deep">
          <p className="text-sm text-white/70">Your balance</p>
          <p className="text-2xl font-extrabold">{myBal === 0 ? "Settled up" : myBal > 0 ? `You get back ${formatMoney(myBal)}` : `You owe ${formatMoney(-myBal)}`}</p>
        </Card>
        <div className="grid grid-cols-2 gap-2">
          <LinkButton href={`/split/new?group=${id}`}><ScanLine size={18} /> Scan a bill</LinkButton>
          <GroupActions
            groupId={id}
            meId={me.id}
            members={members.map((m) => ({ id: m.id, name: m.name, upiId: m.upiId }))}
            transfers={transfers}
            invitePath={invite}
            groupName={group.name}
          />
        </div>

        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Balances{group.simplifyDebts ? " (simplified)" : ""}</h2>
          {transfers.length === 0 && <p className="px-1 text-sm text-muted">Everyone is settled up.</p>}
          {transfers.map((t) => {
            const debtor = members.find((m) => m.id === t.from)!;
            const creditor = members.find((m) => m.id === t.to)!;
            const phone = debtor.userId ? phoneOf.get(debtor.userId) : null;
            const text = `Hi ${debtor.name}! Gentle reminder from Go Dutch: you owe ${creditor.name} ${formatMoney(t.amount)} for “${group.name}”.${creditor.upiId ? ` UPI: ${creditor.upiId}` : ""}`;
            return (
              <Card key={`${t.from}-${t.to}`} className="flex items-center gap-3 !p-3">
                <Avatar name={debtor.name} size={34} />
                <p className="flex-1 text-sm">
                  <b>{debtor.id === me.id ? "You" : debtor.name}</b> {debtor.id === me.id ? "owe" : "owes"} <b>{creditor.id === me.id ? "you" : creditor.name}</b>{" "}
                  <span className={`font-bold tabular ${creditor.id === me.id ? "text-owed" : debtor.id === me.id ? "text-owe" : ""}`}>{formatMoney(t.amount)}</span>
                </p>
                {creditor.id === me.id && (
                  <a href={whatsappLink(text, phone)} target="_blank" rel="noreferrer" className="rounded-xl bg-[#25D366]/15 px-2 py-1 text-xs font-bold text-[#128C7E]">Remind</a>
                )}
              </Card>
            );
          })}
        </section>

        {recurring.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Repeating</h2>
            {recurring.map((r) => {
              const t = r.template as { description: string; amount: string };
              return (
                <Card key={r.id} className="flex items-center gap-3 !p-3">
                  <span className="text-lg">🔁</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{t.description}</p>
                    <p className="text-xs text-muted">
                      {formatMoney(Math.round(parseFloat(t.amount) * 100))} {r.frequency === "weekly" ? "every week" : "every month"} · next {r.nextRun.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}
                    </p>
                  </div>
                  <StopRecurring id={r.id} />
                </Card>
              );
            })}
          </section>
        )}

        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Members</h2>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <span key={m.id} className="flex items-center gap-1.5 rounded-full border border-line bg-card py-1 pl-1 pr-3 text-sm font-semibold">
                <Avatar name={m.name} size={24} /> {m.name}{!m.userId && <span className="text-xs font-normal text-muted">(invited)</span>}
              </span>
            ))}
          </div>
        </section>

        {[...byMonth.entries()].map(([month, list]) => (
          <section key={month} className="flex flex-col gap-2">
            <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">{month}</h2>
            {list.map((e) => {
              const mine = myShare.get(e.id) ?? 0;
              return (
                <Link key={e.id} href={`/expenses/${e.id}`}>
                  <Card className="flex items-center gap-3 !p-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-chip text-lg">{e.kind === "settlement" ? "💸" : categoryEmoji(e.category)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{e.description}{e.status === "pending" && <span className="ml-1 text-xs text-brand-ink">pending</span>}</p>
                      <p className="text-xs text-muted">{e.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} · {formatMoney(e.amount)}</p>
                    </div>
                    {e.kind !== "settlement" && (
                      <span className={`text-sm font-bold tabular ${mine > 0 ? "text-owed" : mine < 0 ? "text-owe" : "text-muted"}`}>
                        {mine === 0 ? "not involved" : `${mine > 0 ? "+" : "−"}${formatMoney(Math.abs(mine))}`}
                      </span>
                    )}
                  </Card>
                </Link>
              );
            })}
          </section>
        ))}
        {expenses.length === 0 && <p className="px-1 text-sm text-muted">No expenses yet. Scan a bill or add one.</p>}
        <p className="px-1 text-xs text-muted">Signed in as @{u.username}. {nameOf(me.id)} in this group.</p>
      </div>
    </>
  );
}
