import Link from "next/link";
import { BarChart3, ChevronRight, ReceiptText, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/session";
import { spentUsd, budgetUsd } from "@/lib/ai/budget";
import { aiMode } from "@/lib/ai/client";
import { Avatar, Card, List, PageHeader, SectionTitle, rowClass } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignOut } from "@/components/sign-out";
import { ProfileForm } from "@/components/profile-form";

export default async function Account() {
  const u = await requireUser("/account");
  const spent = await spentUsd();
  const pct = Math.min(100, (spent / budgetUsd()) * 100);
  return (
    <>
      <PageHeader title="Account" />
      <div className="flex flex-col gap-7 p-4">
        <div className="flex items-center gap-4 px-1 pt-1">
          <Avatar name={u.name} image={u.image} size={64} />
          <div className="min-w-0">
            <p className="truncate text-xl font-semibold tracking-tight">{u.name}</p>
            <p className="truncate text-sm text-muted">
              @{u.username} · {u.email}
            </p>
          </div>
        </div>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Profile and contact</SectionTitle>
          <ProfileForm name={u.name} phone={u.phone ?? ""} upiId={u.upiId ?? ""} />
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Your money</SectionTitle>
          <List>
            <Link href="/insights" className={rowClass}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                <BarChart3 size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Spending insights</span>
                <span className="block text-sm text-muted">Your share by category and month</span>
              </span>
              <ChevronRight size={16} className="text-muted/60" />
            </Link>
            <Link href="/receipts" className={rowClass}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-chip">
                <ReceiptText size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Receipt vault</span>
                <span className="block text-sm text-muted">Search every bill by restaurant or dish</span>
              </span>
              <ChevronRight size={16} className="text-muted/60" />
            </Link>
          </List>
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Appearance</SectionTitle>
          <ThemeToggle />
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>AI usage</SectionTitle>
          <Card className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="flex items-center gap-2 font-medium">
                <Sparkles size={16} className="text-brand-ink" /> Claude Haiku 5.5
              </p>
              <p className="money text-sm text-muted">
                ${spent.toFixed(4)} / ${budgetUsd().toFixed(2)}
              </p>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-chip" role="meter" aria-label="AI budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(pct, 1.5)}%` }} />
            </div>
            <p className="text-xs leading-relaxed text-muted">
              {aiMode() === "live" ? "Live" : "Test mode, $0"}. Bills are read on your phone first; the AI is only asked when the numbers don&apos;t add up.
            </p>
          </Card>
        </section>

        <SignOut />
      </div>
    </>
  );
}
