"use client";
import Link from "next/link";
import { motion } from "motion/react";

/** Segmented control made of links, for filters that live in the URL. */
export function LinkTabs({ value, options, label }: { value: string; options: { value: string; label: string; href: string }[]; label: string }) {
  return (
    <nav aria-label={label} className="grid rounded-xl bg-chip p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Link key={o.value} href={o.href} replace scroll={false} aria-current={on ? "page" : undefined} className={`relative isolate flex h-9 items-center justify-center rounded-lg text-sm font-medium transition-colors duration-200 ${on ? "text-ink" : "text-muted hover:text-ink"}`}>
            {on && <motion.span layoutId={`linktabs-${label}`} className="absolute inset-0 -z-10 rounded-lg bg-card shadow-card" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
            {o.label}
          </Link>
        );
      })}
    </nav>
  );
}
