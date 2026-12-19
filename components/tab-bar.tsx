"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Activity, CircleUser, ScanLine, UserRound, UsersRound } from "lucide-react";
import { Logo } from "./logo";

const tabs = [
  { href: "/groups", label: "Groups", Icon: UsersRound, also: ["/expenses"] },
  { href: "/friends", label: "Friends", Icon: UserRound, also: [] },
  { href: "/activity", label: "Activity", Icon: Activity, also: [] },
  { href: "/account", label: "Account", Icon: CircleUser, also: ["/insights", "/receipts"] },
];

function Dot({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          aria-label="New activity"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          exit={{ scale: 0 }}
          transition={{ type: "spring", stiffness: 600, damping: 22 }}
          className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-card"
        />
      )}
    </AnimatePresence>
  );
}

export function TabBar({ latest }: { latest: string | null }) {
  const path = usePathname();
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    const seen = localStorage.getItem("gd_seen_activity");
    if (path.startsWith("/activity")) {
      localStorage.setItem("gd_seen_activity", new Date().toISOString());
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUnread(false);
    } else setUnread(Boolean(latest && (!seen || latest > seen)));
  }, [path, latest]);
  const onSplit = path.startsWith("/split/") && path !== "/split/new";
  const isActive = (t: (typeof tabs)[number]) => [t.href, ...t.also].some((h) => path === h || path.startsWith(`${h}/`));
  const scanning = path === "/split/new";

  const item = (t: (typeof tabs)[number]) => {
    const active = isActive(t);
    return (
      <li key={t.href} className="relative">
        <Link
          href={t.href}
          aria-current={active ? "page" : undefined}
          className={`group flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-200 ${active ? "text-ink" : "text-muted hover:text-ink"}`}
        >
          {active && <motion.span layoutId="tab-indicator" className="absolute inset-x-0 top-0 mx-auto h-[3px] w-8 rounded-b-full bg-brand" />}
          <span className="relative transition-transform duration-150 group-active:scale-90">
            <t.Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
            {t.href === "/activity" && <Dot show={unread} />}
          </span>
          {t.label}
        </Link>
      </li>
    );
  };

  return (
    <>
      {/* Phones and tablets: bottom bar with a raised scan key */}
      <nav aria-label="Main" className={`fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-(--col) lg:hidden ${onSplit ? "hidden" : ""}`}>
        <div className="border-t border-line bg-card/85 backdrop-blur-xl safe-bottom">
          <ul className="grid h-16 grid-cols-5">
            {item(tabs[0])}
            {item(tabs[1])}
            <li className="flex items-center justify-center">
              <Link
                href="/split/new"
                aria-label="Scan a bill"
                aria-current={scanning ? "page" : undefined}
                className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white shadow-[0_10px_24px_-10px_var(--brand)] transition-transform duration-150 active:scale-90 ${scanning ? "ring-4 ring-brand-soft" : ""}`}
              >
                <ScanLine size={24} strokeWidth={2.2} />
              </Link>
            </li>
            {item(tabs[2])}
            {item(tabs[3])}
          </ul>
        </div>
      </nav>

      {/* Desktop: a quiet left rail */}
      <nav aria-label="Main" className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line px-4 py-5 lg:flex">
        <Link href="/groups" className="mb-7 flex items-center gap-2.5 px-2">
          <Logo size={30} />
          <span className="text-[17px] font-semibold tracking-tight">Go Dutch</span>
        </Link>
        <Link
          href="/split/new"
          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-white shadow-[0_10px_24px_-12px_var(--brand)] transition-[transform,filter] duration-150 hover:brightness-105 active:scale-[0.97]"
        >
          <ScanLine size={18} /> Scan a bill
        </Link>
        <ul className="mt-5 flex flex-col gap-0.5">
          {tabs.map((t) => {
            const active = isActive(t);
            return (
              <li key={t.href} className="relative">
                {active && <motion.span layoutId="rail-indicator" className="absolute inset-0 rounded-xl bg-card shadow-card" />}
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? "text-ink" : "text-muted hover:bg-chip/70 hover:text-ink"}`}
                >
                  <span className="relative">
                    <t.Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                    {t.href === "/activity" && <Dot show={unread} />}
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-auto px-2 text-xs leading-relaxed text-muted">Split the bill by who ate what. GST, service charge and discounts included.</p>
      </nav>
    </>
  );
}
