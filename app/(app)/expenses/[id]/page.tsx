import { asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { addComment, assertMember } from "@/app/actions/groups";
import { formatMoney } from "@/lib/money";
import { categoryEmoji } from "@/lib/categories";
import { Avatar, List, PageHeader, SectionTitle } from "@/components/ui";
import { DeleteExpense } from "@/components/delete-expense";
import { ConfirmButton } from "@/components/confirm-button";
import { SubmitButton } from "@/components/submit-button";

const tz = { timeZone: "Asia/Kolkata" } as const;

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
  const how = e.splitMode === "bill" ? "Split by who ate what" : e.kind === "expense" ? `Split ${e.splitMode === "equal" ? "equally" : `by ${e.splitMode}`}` : "Payment";

  return (
    <>
      <PageHeader title={e.kind === "settlement" ? "Payment" : "Expense"} back={e.groupId ? `/groups/${e.groupId}` : "/activity"} />
      <div className="flex flex-col gap-7 p-4">
        <div className="flex flex-col items-center gap-3 pt-2 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-card text-3xl shadow-card">{e.kind === "settlement" ? "💸" : categoryEmoji(e.category)}</span>
          <div>
            <h1 className="text-lg font-medium">{e.description}</h1>
            <p className={`money mt-1 text-[40px] font-semibold leading-none tracking-[-0.035em] ${e.deletedAt ? "text-muted line-through" : ""}`}>{formatMoney(e.amount)}</p>
          </div>
          <p className="text-sm text-muted">
            {how} · added by {creator?.name ?? "someone"} on {e.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", ...tz })}
            {e.deletedAt ? " · deleted" : ""}
          </p>
        </div>

        {e.status === "pending" && payee?.userId === u.id && (
          <div className="flex items-center gap-3 rounded-2xl bg-brand-soft p-4">
            <p className="flex-1 text-sm text-brand-ink">Did you receive this payment?</p>
            <ConfirmButton expenseId={e.id} />
          </div>
        )}

        <section className="flex flex-col gap-2.5">
          <SectionTitle>{e.kind === "settlement" ? "Between" : "Who paid, who owes"}</SectionTitle>
          <List>
            {shares.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={s.name} size={34} />
                <span className="min-w-0 flex-1 truncate font-medium">{s.userId === u.id ? "You" : s.name}</span>
                <span className="text-right text-sm tabular">
                  {s.paid > 0 && <span className="block font-medium text-owed">paid {formatMoney(s.paid)}</span>}
                  {s.owed > 0 && (
                    <span className="block text-muted">
                      {e.kind === "settlement" ? "received" : "share"} {formatMoney(s.owed)}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </List>
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Comments</SectionTitle>
          {comments.length > 0 && (
            <ol className="flex flex-col gap-3">
              {comments.map((c) => {
                const who = authors.find((a) => a.id === c.userId)?.name ?? "Someone";
                const mine = c.userId === u.id;
                return (
                  <li key={c.id} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                    <Avatar name={who} size={26} />
                    <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-snug ${mine ? "rounded-br-md bg-primary text-on-primary" : "rounded-bl-md bg-card shadow-card"}`}>
                      {!mine && <p className="mb-0.5 text-xs font-medium text-muted">{who}</p>}
                      {c.body}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {comments.length === 0 && (
            <p className="flex items-center gap-2 px-1 text-sm text-muted">
              <MessageCircle size={15} /> No comments yet. Ask about an item or leave a note.
            </p>
          )}
          <form action={addC} className="flex gap-2">
            <label className="flex-1">
              <span className="sr-only">Comment</span>
              <input name="body" required maxLength={500} placeholder="Add a comment" className="field h-12 w-full px-4" />
            </label>
            <SubmitButton className="!h-12">Post</SubmitButton>
          </form>
        </section>
        {!e.deletedAt && <DeleteExpense id={e.id} />}
      </div>
    </>
  );
}
