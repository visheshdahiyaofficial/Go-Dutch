import Link from "next/link";
import { eq } from "drizzle-orm";
import { ChevronRight, HandCoins, Plus, Sparkles, UsersRound } from "lucide-react";
import { listMyGroups, pendingForMe } from "@/app/actions/groups";
import { requireUser } from "@/lib/session";
import { friendBalances, groupBalances } from "@/lib/balances";
import { db, schema } from "@/lib/db";
import { AvatarStack, Empty, Hero, LinkButton, List, Money, PageHeader, SectionTitle, buttonClass, rowClass } from "@/components/ui";
import { AnimatedMoney } from "@/components/motion";
import { formatMoney } from "@/lib/money";
import { ConfirmButton } from "@/components/confirm-button";

export default async function Groups() {
  const u = await requireUser("/groups");
  const [groups, { overall }, pending] = await Promise.all([listMyGroups(), friendBalances(u.id), pendingForMe()]);
  const rows = await Promise.all(
    groups.map(async (g) => {
      const [members, bal] = await Promise.all([
        db.select({ id: schema.groupMembers.id, name: schema.groupMembers.name, userId: schema.groupMembers.userId }).from(schema.groupMembers).where(eq(schema.groupMembers.groupId, g.id)),
        groupBalances(g.id),
      ]);
      const m = members.find((x) => x.userId === u.id);
      return { ...g, members, mine: m ? bal.get(m.id) ?? 0 : 0 };
    }),
  );
  const open = rows.filter((r) => r.mine !== 0).length;
  return (
    <>
      <PageHeader
        title="Groups"
        action={
          <Link href="/groups/new" aria-label="New group" className={buttonClass("soft", "sm", "!px-2.5")}>
            <Plus size={18} /> <span className="hidden sm:inline">New group</span>
          </Link>
        }
      />
      <div className="flex flex-col gap-7 p-4">
        <Hero
          label={overall === 0 ? "Overall" : overall > 0 ? "Overall, you're owed" : "Overall, you owe"}
          sub={rows.length ? (open ? `Open balances in ${open} of ${rows.length} group${rows.length > 1 ? "s" : ""}` : "Nothing outstanding anywhere") : "Start a group, or split a bill on its own."}
        >
          {overall === 0 ? <span>All settled up</span> : <AnimatedMoney value={Math.abs(overall)} className={overall > 0 ? "text-owed" : "text-owe"} />}
        </Hero>

        {pending.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <SectionTitle>Waiting for you</SectionTitle>
            <List>
              {pending.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                    <HandCoins size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.description}</p>
                    <p className="text-sm text-muted">{formatMoney(p.amount)} · did it arrive?</p>
                  </div>
                  <ConfirmButton expenseId={p.id} />
                </div>
              ))}
            </List>
          </section>
        )}

        {rows.length === 0 ? (
          <Empty
            icon={<UsersRound size={24} />}
            title="No groups yet"
            action={
              <div className="flex flex-col gap-2 sm:flex-row">
                <LinkButton href="/groups/new">
                  <Plus size={18} /> Start a group
                </LinkButton>
                <LinkButton href="/split/new" variant="secondary">
                  <Sparkles size={16} /> Split a bill now
                </LinkButton>
              </div>
            }
          >
            Make one for your flat, the office lunch crew or your next trip. Balances add up across every bill.
          </Empty>
        ) : (
          <section className="flex flex-col gap-2.5">
            <SectionTitle>Your groups</SectionTitle>
            <List>
              {rows.map((g) => (
                <Link key={g.id} href={`/groups/${g.id}`} className={rowClass}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-chip text-xl">{g.emoji ?? "🍽️"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{g.name}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <AvatarStack names={g.members.map((m) => m.name)} size={18} />
                      <span className="text-xs text-muted">{g.members.length} people</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {g.mine === 0 ? (
                      <span className="text-sm text-muted">settled up</span>
                    ) : (
                      <>
                        <p className={`text-xs ${g.mine > 0 ? "text-owed" : "text-owe"}`}>{g.mine > 0 ? "you get back" : "you owe"}</p>
                        <Money amount={Math.abs(g.mine)} className={`font-semibold ${g.mine > 0 ? "text-owed" : "text-owe"}`} />
                      </>
                    )}
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-muted/60" />
                </Link>
              ))}
            </List>
          </section>
        )}
      </div>
    </>
  );
}
