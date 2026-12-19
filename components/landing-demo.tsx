"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Mic, RotateCcw } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { Avatar } from "./ui";
import { AnimatedMoney, Stamp } from "./motion";

const ITEMS = [
  { id: "pt", name: "Paneer tikka", amt: 32000 },
  { id: "gn", name: "Garlic naan × 2", amt: 12000 },
  { id: "cb", name: "Chicken biryani", amt: 38000 },
  { id: "kb", name: "Kingfisher beer", amt: 30000 },
];
const PEOPLE: { name: string; say: string; claims: Record<string, string> }[] = [
  { name: "You", say: "Paneer tikka and half the naan", claims: { pt: "", gn: "½ " } },
  { name: "Riya", say: "Maine aadha naan aur aadhi biryani khayi", claims: { gn: "½ ", cb: "½ " } },
  { name: "Aman", say: "The beer and the rest of the biryani", claims: { cb: "½ ", kb: "" } },
];
const TOTALS = [37627, 24754, 53319];

/** The landing page's live demo: three voice notes land on a real-looking bill, then the exact split. */
export function LandingDemo() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(0); // 0 bill · 1–3 voice notes · 4 split · 5 reset
  const shownPhase = reduce ? 4 : phase;
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setPhase((p) => (p + 1) % 6), phase === 4 ? 4600 : phase === 5 ? 500 : phase === 0 ? 1200 : 1800);
    return () => clearTimeout(t);
  }, [phase, reduce]);
  const spoken = shownPhase === 5 ? 0 : Math.min(shownPhase, 3);
  const speaker = shownPhase >= 1 && shownPhase <= 3 ? PEOPLE[shownPhase - 1] : null;

  return (
    <div className="relative mx-auto w-full max-w-[420px] lg:mr-0">
      <div aria-hidden className="absolute -inset-x-10 -inset-y-8 -z-10 rounded-[48px] bg-[radial-gradient(60%_55%_at_60%_40%,color-mix(in_oklab,var(--brand)_16%,transparent),transparent_70%)]" />
      <motion.div className="receipt-wrap" animate={{ rotate: shownPhase === 4 ? 0 : -1.2 }} transition={{ type: "spring", stiffness: 120, damping: 18 }}>
        <div className="relative rounded-t-2xl bg-card px-6 pb-5 pt-6">
          <div className="text-center">
            <p className="font-mono text-base font-semibold uppercase tracking-[0.12em]">Spice Route</p>
            <p className="mt-0.5 text-xs text-muted">Table 7 · 3 guests · 19 Dec</p>
          </div>
          <div className="my-4 border-t border-dashed border-line" />
          <ul className="flex flex-col gap-3">
            {ITEMS.map((it) => {
              const claimers = PEOPLE.slice(0, spoken).filter((p) => it.id in p.claims);
              return (
                <li key={it.id} className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium">{it.name}</p>
                    <div className="mt-1 flex min-h-5 flex-wrap gap-1">
                      <AnimatePresence>
                        {claimers.map((p) => (
                          <motion.span
                            key={p.name}
                            layout
                            initial={{ scale: 0.4, opacity: 0, y: 6 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.6, opacity: 0 }}
                            transition={{ type: "spring", stiffness: 520, damping: 26 }}
                            className="flex items-center gap-1 rounded-md bg-brand-soft py-0.5 pl-0.5 pr-1.5 text-xs font-medium text-brand-ink"
                          >
                            <Avatar name={p.name} size={16} />
                            {p.claims[it.id]}
                            {p.name}
                          </motion.span>
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                  <span className="money text-[15px]">{formatMoney(it.amt)}</span>
                </li>
              );
            })}
          </ul>
          <div className="my-4 border-t border-dashed border-line" />
          <div className="flex flex-col gap-1 font-mono text-[12.5px] text-muted">
            {[
              ["Discount on food", -8200],
              ["Service charge 5%", 5190],
              ["CGST + SGST 5% (food)", 3690],
              ["VAT 10% (beer only)", 3000],
            ].map(([l, v]) => (
              <div key={l as string} className="flex items-baseline gap-2">
                <span>{l}</span>
                <span className="leader" />
                <span className="tabular">{formatMoney(v as number)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-semibold">Total</span>
            <span className="money text-lg font-semibold">{formatMoney(115700)}</span>
          </div>
          <AnimatePresence initial={false}>
            {shownPhase === 4 && (
              <motion.div key="totals" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 34 }} className="overflow-hidden">
                <div className="mt-4 flex flex-col gap-2 rounded-xl bg-chip p-3">
                  {PEOPLE.map((p, i) => (
                    <div key={p.name} className="flex items-center gap-2.5">
                      <Avatar name={p.name} size={24} />
                      <span className="flex-1 text-sm font-medium">{p.name}</span>
                      <AnimatedMoney value={TOTALS[i]} countUp={!reduce} delay={0.15 + i * 0.1} className="money text-sm font-semibold" />
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {shownPhase === 4 && (
              <motion.div key="stamp" exit={{ opacity: 0 }} className="absolute right-5 top-5">
                <Stamp delay={0.9}>
                  Split
                  <br />
                  exactly
                </Stamp>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="receipt-edge" />
      </motion.div>

      <div aria-live="off" className="pointer-events-none absolute left-2 top-[58%] sm:-left-8 sm:top-[38%] lg:-left-16 xl:-left-52 xl:top-[42%]">
        <AnimatePresence mode="wait">
          {speaker && (
            <motion.div
              key={speaker.name}
              initial={{ opacity: 0, y: 12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              className="flex max-w-[15.5rem] items-start gap-2.5 rounded-2xl rounded-bl-md bg-primary px-3.5 py-3 text-sm leading-snug text-on-primary shadow-float"
            >
              <Avatar name={speaker.name} size={24} />
              <span>
                <span className="mb-1 flex items-center gap-1.5 text-[11px] font-medium opacity-70">
                  <Mic size={11} /> {speaker.name} · voice note
                </span>
                “{speaker.say}”
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {!reduce && (
        <button type="button" onClick={() => setPhase(0)} className="mx-auto mt-5 flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted transition-colors hover:text-ink">
          <RotateCcw size={12} /> Replay
        </button>
      )}
    </div>
  );
}
