import { eq, inArray } from "drizzle-orm";
import { BellRing, ChevronRight, Send, UsersRound } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { friendBalances } from "@/lib/balances";
import { formatMoney } from "@/lib/money";
import { whatsappLink } from "@/lib/upi";
import { Avatar, Empty, List, Money, PageHeader, SectionTitle, buttonClass, rowClass } from "@/components/ui";
import { AddFriend } from "@/components/add-friend";

export default async function Friends() {
  const u = await requireUser("/friends");
  const { pairs } = await friendBalances(u.id);
  const fr = await db.select({ friendId: schema.friendships.friendId }).from(schema.friendships).where(eq(schema.friendships.userId, u.id));
  const ids = [...new Set([...fr.map((f) => f.friendId), ...pairs.map((p) => p.userId).filter((x): x is string => Boolean(x))])];
  const users = ids.length ? await db.select({ id: schema.user.id, name: schema.user.name, username: schema.user.username, image: schema.user.image, phone: schema.user.phone }).from(schema.user).where(inArray(schema.user.id, ids)) : [];
  const rows = [
    ...users.map((f) => ({ key: f.id, name: f.name, handle: f.username, image: f.image, phone: f.phone, amount: pairs.find((p) => p.userId === f.id)?.amount ?? 0 })),
    ...pairs.filter((p) => !p.userId).map((p) => ({ key: p.key, name: p.name, handle: null as string | null, image: null as string | null, phone: null as string | null, amount: p.amount })),
  ].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const invite = whatsappLink(`I'm splitting bills on Go Dutch — snap the bill, say what you had, pay by UPI. Join me: ${process.env.NEXT_PUBLIC_APP_URL ?? "https://go-dutch-beryl.vercel.app"}/signup`);

  return (
    <>
      <PageHeader title="Friends" />
      <div className="flex flex-col gap-7 p-4">
        <section className="flex flex-col gap-2.5">
          <SectionTitle>Add a friend</SectionTitle>
          <AddFriend />
          <List>
            <a href={invite} target="_blank" rel="noreferrer" className={rowClass}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                <Send size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Invite on WhatsApp</span>
                <span className="block text-sm text-muted">For friends who aren&apos;t on Go Dutch yet</span>
              </span>
              <ChevronRight size={16} className="text-muted/60" />
            </a>
          </List>
        </section>

        {rows.length === 0 ? (
          <Empty icon={<UsersRound size={24} />} title="No friends yet">
            Add someone by their @username, or share a group invite. People you split with show up here with your balance.
          </Empty>
        ) : (
          <section className="flex flex-col gap-2.5">
            <SectionTitle>Balances</SectionTitle>
            <List>
              {rows.map((f) => (
                <div key={f.key} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={f.name} image={f.image} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{f.name}</p>
                    <p className="truncate text-xs text-muted">{f.handle ? `@${f.handle}` : "not on Go Dutch yet"}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {f.amount === 0 ? (
                      <span className="text-sm text-muted">settled up</span>
                    ) : (
                      <>
                        <span className={`text-xs ${f.amount > 0 ? "text-owed" : "text-owe"}`}>{f.amount > 0 ? "owes you" : "you owe"}</span>
                        <Money amount={Math.abs(f.amount)} className={`font-semibold ${f.amount > 0 ? "text-owed" : "text-owe"}`} />
                      </>
                    )}
                  </div>
                  {f.amount > 0 && (
                    <a
                      href={whatsappLink(`Hi ${f.name}! Reminder from Go Dutch: you owe me ${formatMoney(f.amount)}.${u.upiId ? ` My UPI: ${u.upiId}` : ""}`, f.phone)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Remind ${f.name} on WhatsApp`}
                      className={buttonClass("soft", "sm", "!px-2.5")}
                    >
                      <BellRing size={15} />
                    </a>
                  )}
                </div>
              ))}
            </List>
          </section>
        )}
      </div>
    </>
  );
}
