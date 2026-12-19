import Link from "next/link";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { BellRing, Check, ReceiptText, Repeat } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { assertMember } from "@/app/actions/groups";
import { groupBalances } from "@/lib/balances";
import { simplifyDebts } from "@/lib/split/simplify";
import { formatMoney } from "@/lib/money";
import { categoryEmoji } from "@/lib/categories";
import { whatsappLink } from "@/lib/upi";
import { Avatar, Empty, Hero, List, Money, PageHeader, SectionTitle, buttonClass, rowClass } from "@/components/ui";
import { AnimatedMoney } from "@/components/motion";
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
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <span aria-hidden>{group.emoji ?? "🍽️"}</span>
            {group.name}
          </span>
        }
        back="/groups"
      />
      <div className="flex flex-col gap-7 p-4">
        <Hero label={myBal === 0 ? "Your balance" : myBal > 0 ? "You get back" : "You owe"} sub={`${members.length} people · ${expenses.length} ${expenses.length === 1 ? "entry" : "entries"}`}>
          {myBal === 0 ? <span>Settled up</span> : <AnimatedMoney value={Math.abs(myBal)} className={myBal > 0 ? "text-owed" : "text-owe"} />}
        </Hero>
        <GroupActions
          groupId={id}
          meId={me.id}
          members={members.map((m) => ({ id: m.id, name: m.name, upiId: m.upiId }))}
          transfers={transfers}
          invitePath={invite}
          groupName={group.name}
          scanHref={`/split/new?group=${id}`}
        />

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Balances{group.simplifyDebts ? " · fewest payments" : ""}</SectionTitle>
          {transfers.length === 0 ? (
            <List>
              <p className="flex items-center gap-2 px-4 py-3.5 text-sm text-muted">
                <Check size={16} className="text-owed" /> Everyone is settled up.
              </p>
            </List>
          ) : (
            <List>
              {transfers.map((t) => {
                const debtor = members.find((m) => m.id === t.from)!;
                const creditor = members.find((m) => m.id === t.to)!;
                const phone = debtor.userId ? phoneOf.get(debtor.userId) : null;
                const text = `Hi ${debtor.name}! Gentle reminder from Go Dutch: you owe ${creditor.name} ${formatMoney(t.amount)} for “${group.name}”.${creditor.upiId ? ` UPI: ${creditor.upiId}` : ""}`;
                const toMe = creditor.id === me.id;
                const fromMe = debtor.id === me.id;
                return (
                  <div key={`${t.from}-${t.to}`} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex items-center">
                      <Avatar name={debtor.name} size={32} className="ring-2 ring-card" />
                      <Avatar name={creditor.name} size={22} className="-ml-2.5 mt-4 ring-2 ring-card" />
                    </span>
                    <p className="min-w-0 flex-1 text-sm leading-snug">
                      <span className="font-medium">{fromMe ? "You" : debtor.name}</span> <span className="text-muted">{fromMe ? "owe" : "owes"}</span> <span className="font-medium">{toMe ? "you" : creditor.name}</span>
                      <br />
                      <Money amount={t.amount} className={`font-semibold ${toMe ? "text-owed" : fromMe ? "text-owe" : ""}`} />
                    </p>
                    {toMe && (
                      <a href={whatsappLink(text, phone)} target="_blank" rel="noreferrer" className={buttonClass("soft", "sm")}>
                        <BellRing size={14} /> Remind
                      </a>
                    )}
                  </div>
                );
              })}
            </List>
          )}
        </section>

        {recurring.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <SectionTitle>Repeating</SectionTitle>
            <List>
              {recurring.map((r) => {
                const t = r.template as { description: string; amount: string };
                return (
                  <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chip text-muted">
                      <Repeat size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{t.description}</p>
                      <p className="text-xs text-muted">
                        {formatMoney(Math.round(parseFloat(t.amount) * 100))} {r.frequency === "weekly" ? "every week" : "every month"} · next {r.nextRun.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}
                      </p>
                    </div>
                    <StopRecurring id={r.id} />
                  </div>
                );
              })}
            </List>
          </section>
        )}

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Members</SectionTitle>
          <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-5 pb-1">
            {members.map((m) => (
              <div key={m.id} className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center">
                <Avatar name={m.name} size={44} />
                <span className="w-full truncate text-xs font-medium">{m.id === me.id ? "You" : m.name}</span>
                {!m.userId && <span className="-mt-1 text-[10px] text-muted">invited</span>}
              </div>
            ))}
          </div>
        </section>

        {[...byMonth.entries()].map(([month, list]) => (
          <section key={month} className="flex flex-col gap-2.5">
            <SectionTitle>{month}</SectionTitle>
            <List>
              {list.map((e) => {
                const mine = myShare.get(e.id) ?? 0;
                return (
                  <Link key={e.id} href={`/expenses/${e.id}`} className={rowClass}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chip text-lg">{e.kind === "settlement" ? "💸" : categoryEmoji(e.category)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {e.description}
                        {e.status === "pending" && <span className="ml-1.5 rounded bg-brand-soft px-1.5 py-0.5 text-[11px] font-medium text-brand-ink">pending</span>}
                      </p>
                      <p className="text-xs text-muted">
                        {e.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} · {formatMoney(e.amount)}
                      </p>
                    </div>
                    {e.kind !== "settlement" && (
                      <span className={`shrink-0 text-sm font-semibold tabular ${mine > 0 ? "text-owed" : mine < 0 ? "text-owe" : "font-normal text-muted"}`}>
                        {mine === 0 ? "not involved" : `${mine > 0 ? "+" : "−"}${formatMoney(Math.abs(mine))}`}
                      </span>
                    )}
                  </Link>
                );
              })}
            </List>
          </section>
        ))}
        {expenses.length === 0 && (
          <Empty icon={<ReceiptText size={24} />} title="No expenses yet">
            Scan a bill or add an expense. Everyone&apos;s balance updates as you go.
          </Empty>
        )}
        <p className="px-1 text-xs text-muted">
          Signed in as @{u.username}. {nameOf(me.id)} in this group.
        </p>
      </div>
    </>
  );
}
