import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { friendBalances } from "@/lib/balances";
import { formatMoney } from "@/lib/money";
import { whatsappLink } from "@/lib/upi";
import { Avatar, Balance, Card, Empty, PageHeader } from "@/components/ui";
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
      <div className="flex flex-col gap-3 p-4">
        <AddFriend />
        <a href={invite} target="_blank" rel="noreferrer" className="text-center text-sm font-semibold text-teal">Invite friends on WhatsApp</a>
        {rows.length === 0 && <Empty title="No friends yet">Add someone by their @username, or share a group invite link.</Empty>}
        {rows.map((f) => (
          <Card key={f.key} className="flex items-center gap-3 !p-3">
            <Avatar name={f.name} image={f.image} size={42} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{f.name}</p>
              <p className="text-xs text-muted">{f.handle ? `@${f.handle}` : "not on Go Dutch yet"}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <Balance amount={f.amount} className="text-sm" />
              {f.amount > 0 && (
                <a href={whatsappLink(`Hi ${f.name}! Reminder from Go Dutch: you owe me ${formatMoney(f.amount)}.${u.upiId ? ` My UPI: ${u.upiId}` : ""}`, f.phone)} target="_blank" rel="noreferrer" className="text-xs font-bold text-[#128C7E]">Remind on WhatsApp</a>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
