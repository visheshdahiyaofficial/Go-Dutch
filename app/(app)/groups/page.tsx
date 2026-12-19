import Link from "next/link";
import { Plus } from "lucide-react";
import { listMyGroups, pendingForMe } from "@/app/actions/groups";
import { requireUser } from "@/lib/session";
import { friendBalances, groupBalances } from "@/lib/balances";
import { db, schema } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { Balance, Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { ConfirmButton } from "@/components/confirm-button";

export default async function Groups() {
  const u = await requireUser("/groups");
  const [groups, { overall }, pending] = await Promise.all([listMyGroups(), friendBalances(u.id), pendingForMe()]);
  const rows = await Promise.all(
    groups.map(async (g) => {
      const [m] = await db.select({ id: schema.groupMembers.id }).from(schema.groupMembers).where(and(eq(schema.groupMembers.groupId, g.id), eq(schema.groupMembers.userId, u.id))).limit(1);
      const bal = await groupBalances(g.id);
      return { ...g, mine: m ? bal.get(m.id) ?? 0 : 0 };
    }),
  );
  return (
    <>
      <PageHeader title="Groups" action={<Link href="/groups/new" aria-label="New group" className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-soft text-brand-ink"><Plus size={20} /></Link>} />
      <div className="flex flex-col gap-3 p-4">
        <Card className="bg-deep text-white !border-deep">
          <p className="text-sm text-white/70">Overall</p>
          <p className="text-2xl font-extrabold">
            {overall === 0 ? "You're all settled up" : overall > 0 ? `You are owed ${formatMoney(overall)}` : `You owe ${formatMoney(-overall)}`}
          </p>
        </Card>
        {pending.map((p) => (
          <Card key={p.id} className="flex items-center gap-3 border-brand !bg-brand-soft">
            <p className="flex-1 text-sm"><b>{p.description}</b> — {formatMoney(p.amount)}. Did you get it?</p>
            <ConfirmButton expenseId={p.id} />
          </Card>
        ))}
        {rows.length === 0 && (
          <Empty title="No groups yet">
            Make one for your flat, office lunch crew or next trip.
            <div className="mt-4"><LinkButton href="/groups/new">Start a group</LinkButton></div>
          </Empty>
        )}
        {rows.map((g) => (
          <Link key={g.id} href={`/groups/${g.id}`}>
            <Card className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-chip text-2xl">{g.emoji ?? "🍽️"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{g.name}</p>
                <Balance amount={g.mine} className="text-sm" />
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
