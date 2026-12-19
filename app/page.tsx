import Link from "next/link";
import { redirect } from "next/navigation";
import { Mic, ScanLine, Send } from "lucide-react";
import { getSession } from "@/lib/auth";
import { LinkButton, buttonClass } from "@/components/ui";
import { Logo } from "@/components/logo";
import { LandingDemo } from "@/components/landing-demo";

const STEPS = [
  { n: "01", Icon: ScanLine, title: "Snap the bill", body: "Read on your phone in seconds. GST, VAT on liquor, service charge, discounts and round-off, all checked against the printed total." },
  { n: "02", Icon: Mic, title: "Say what you had", body: "Pass the phone round, or scan a QR to join. “Aadha naan aur biryani” works as well as “half the naan”." },
  { n: "03", Icon: Send, title: "Pay your exact share", body: "Every tax lands only on what it applies to. Everyone gets a UPI link for their share, to the paisa." },
];

export default async function Home() {
  const s = await getSession();
  if (s) redirect("/groups");
  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo size={30} />
          <span className="text-[17px] font-semibold tracking-tight">Go Dutch</span>
        </Link>
        <nav className="flex items-center gap-1.5">
          <Link href="/login" className={buttonClass("ghost", "sm")}>
            Sign in
          </Link>
          <Link href="/signup" className={buttonClass("primary", "sm")}>
            Get started
          </Link>
        </nav>
      </header>

      <main className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-16 pt-8 lg:grid-cols-[1.08fr_1fr] lg:gap-10 lg:px-8 lg:pb-24 lg:pt-16">
        <section>
          <p className="inline-flex items-center gap-2 rounded-full bg-card py-1 pl-2 pr-3 text-[13px] font-medium text-muted shadow-card">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" /> Bill splitting that knows who ate what
          </p>
          <h1 className="mt-6 text-[44px] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-[60px] lg:text-[68px]">
            Everyone pays for what they <span className="text-brand">actually ate.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Snap the bill. Everyone says what they had, in English or हिन्दी. Go Dutch splits the GST, service charge and discounts to the paisa, and sends each person a UPI link.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <LinkButton href="/split/new" size="lg">
              Split a sample bill
            </LinkButton>
            <LinkButton href="/signup" size="lg" variant="secondary">
              Create a free account
            </LinkButton>
          </div>
          <p className="mt-4 text-sm text-muted">No app to install. Friends join from a QR code, no account needed.</p>
        </section>
        <LandingDemo />
      </main>

      <section className="mx-auto max-w-6xl px-5 pb-16 lg:px-8">
        <div className="grid gap-px overflow-hidden rounded-3xl bg-line shadow-card md:grid-cols-3">
          {STEPS.map(({ n, Icon, title, body }) => (
            <div key={n} className="flex flex-col gap-3 bg-card p-6">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
                  <Icon size={19} />
                </span>
                <span className="font-mono text-xs text-muted">{n}</span>
              </div>
              <h2 className="mt-2 text-lg font-semibold tracking-tight">{title}</h2>
              <p className="text-[15px] leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-20 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-primary px-6 py-8 text-on-primary sm:flex-row sm:items-center sm:px-10">
          <div>
            <p className="text-2xl font-semibold tracking-tight">An equal split made Riya overpay ₹138.</p>
            <p className="mt-1 opacity-70">She had half the naan and half a biryani. Go Dutch would have caught it.</p>
          </div>
          <Link href="/split/new" className="inline-flex h-12 shrink-0 items-center justify-center rounded-2xl bg-brand px-5 font-semibold text-white transition-[transform,filter] duration-150 hover:brightness-105 active:scale-[0.97]">
            Try it on a bill
          </Link>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col gap-2 border-t border-line px-5 py-8 text-sm text-muted sm:flex-row sm:justify-between lg:px-8">
        <span>Go Dutch · split the bill by who ate what</span>
        <span>Made for Indian restaurant bills</span>
      </footer>
    </div>
  );
}
