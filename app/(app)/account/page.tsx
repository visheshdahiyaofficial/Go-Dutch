import Link from "next/link";
import { requireUser } from "@/lib/session";
import { updateProfile } from "@/app/actions/groups";
import { spentUsd, budgetUsd } from "@/lib/ai/budget";
import { aiMode } from "@/lib/ai/client";
import { Avatar, Button, Card, Input, PageHeader } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignOut } from "@/components/sign-out";

export default async function Account() {
  const u = await requireUser("/account");
  const [spent] = await Promise.all([spentUsd()]);
  return (
    <>
      <PageHeader title="Account" />
      <div className="flex flex-col gap-4 p-4">
        <Card className="flex items-center gap-3">
          <Avatar name={u.name} image={u.image} size={56} />
          <div>
            <p className="text-lg font-bold">{u.name}</p>
            <p className="text-sm text-muted">@{u.username} · {u.email}</p>
          </div>
        </Card>
        <form action={updateProfile} className="flex flex-col gap-3">
          <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Profile and contact</h2>
          <Input label="Name" name="name" defaultValue={u.name} />
          <Input label="Phone" name="phone" type="tel" defaultValue={u.phone ?? ""} placeholder="+91 98765 43210" />
          <Input label="UPI ID" name="upiId" defaultValue={u.upiId ?? ""} placeholder="name@okaxis" autoCapitalize="none" />
          <Button variant="secondary">Save profile</Button>
        </form>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/insights" className="rounded-3xl border border-line bg-card p-4 font-semibold">📊 Spending insights</Link>
          <Link href="/receipts" className="rounded-3xl border border-line bg-card p-4 font-semibold">🧾 Receipt vault</Link>
        </div>
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Appearance</h2>
          <ThemeToggle />
        </section>
        <Card className="text-sm">
          <p className="font-semibold">AI usage</p>
          <p className="text-muted">
            ${spent.toFixed(4)} of ${budgetUsd().toFixed(2)} used · Claude Haiku 5.5 · {aiMode() === "live" ? "live" : "test mode ($0)"}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-chip">
            <div className="h-full bg-brand" style={{ width: `${Math.min(100, (spent / budgetUsd()) * 100)}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">Bills are read on your phone first; the AI is only called when the numbers don&apos;t add up.</p>
        </Card>
        <SignOut />
      </div>
    </>
  );
}
