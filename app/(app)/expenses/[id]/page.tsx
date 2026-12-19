import { asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { addComment, assertMember } from "@/app/actions/groups";
import { formatMoney } from "@/lib/money";
import { categoryEmoji } from "@/lib/categories";
import { Avatar, Button, Card, PageHeader } from "@/components/ui";
import { DeleteExpense } from "@/components/delete-expense";
import { ConfirmButton } from "@/components/confirm-button";

export default async function ExpensePage({ params }: PageProps<"/expenses/[id]">) {
  const { id } = await params;
  const u = await requireUser(`/expenses/${id}`);
  const [e] = await db.select().from(schema.expenses).where(eq(schema.expenses.id, id)).limit(1);
  if (!e) notFound();
  const shares = await db.select().from(schema.expenseShares).where(eq(schema.expenseShares.expenseId, id));
  if (e.groupId) await assertMember(e.groupId);
  else if (!shares.some((s) => s.userId === u.id) && e.createdBy !== u.id) notFound();
  const comments = await db.select().from(schema.comments).where(eq(schema.comments.expenseId, id)).orderBy(asc(schema.comments.createdAt));
  const authors = comments.length ? await db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, comments.map((c) => c.userId))) : [];
  const [creator] = await db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, e.createdBy)).limit(1);
  const payee = shares.find((s) => s.owed > 0);
  const addC = addComment.bind(null, id);

  return (
    <>
      <PageHeader title={e.description} back={e.groupId ? `/groups/${e.groupId}` : "/activity"} />
      <div className="flex flex-col gap-4 p-4">
        <Card className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-chip text-2xl">{e.kind === "settlement" ? "💸" : categoryEmoji(e.category)}</span>
          <div className="flex-1">
            <p className="text-2xl font-extrabold tabular">{formatMoney(e.amount)}</p>
            <p className="text-xs text-muted">
              Added by {creator?.name ?? "someone"} on {e.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
              {e.splitMode === "bill" ? " · split by who ate what" : e.kind === "expense" ? ` · split ${e.splitMode}` : ""}
              {e.deletedAt ? " · deleted" : ""}
            </p>
          </div>
        </Card>
        {e.status === "pending" && payee?.userId === u.id && (
          <Card className="flex items-center gap-3 border-brand !bg-brand-soft"><p className="flex-1 text-sm">Did you receive this payment?</p><ConfirmButton expenseId={e.id} /></Card>
        )}
        <section className="flex flex-col gap-2">
          {shares.map((s) => (
            <Card key={s.id} className="flex items-center gap-3 !p-3 text-sm">
              <Avatar name={s.name} size={32} />
              <span className="flex-1 font-semibold">{s.userId === u.id ? "You" : s.name}</span>
              <span className="text-right tabular">
                {s.paid > 0 && <span className="block text-owed">paid {formatMoney(s.paid)}</span>}
                {s.owed > 0 && <span className="block text-muted">{e.kind === "settlement" ? "received" : "share"} {formatMoney(s.owed)}</span>}
              </span>
            </Card>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Comments</h2>
          {comments.map((c) => (
            <Card key={c.id} className="!p-3 text-sm">
              <p className="font-semibold">{authors.find((a) => a.id === c.userId)?.name ?? "Someone"}</p>
              <p>{c.body}</p>
            </Card>
          ))}
          <form action={addC} className="flex gap-2">
            <input name="body" placeholder="Add a comment" className="h-11 flex-1 rounded-2xl border border-line bg-card px-4 text-[16px] outline-none focus:border-brand" />
            <Button>Post</Button>
          </form>
        </section>
        {!e.deletedAt && <DeleteExpense id={e.id} />}
      </div>
    </>
  );
}
