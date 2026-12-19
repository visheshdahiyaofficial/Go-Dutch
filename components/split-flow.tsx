"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, ArrowRight, Check, ChevronDown, Copy, Info, Plus, QrCode, ScanText, Sparkles, Trash2, X } from "lucide-react";
import type { BillParticipant, BillState } from "@/lib/bill-state";
import type { Contact } from "@/lib/contacts";
import type { Bill, BillCharge, BillItem, ItemCategory, Scope } from "@/lib/split/types";
import { billTotal, computeSplit, equalSplit, reconciles } from "@/lib/split/engine";
import { simplifyDebts } from "@/lib/split/simplify";
import { formatMoney, fromPaise, toPaise } from "@/lib/money";
import { upiAppLinks, upiLink, whatsappLink } from "@/lib/upi";
import { useSpeechSupported, VOICE_UNSUPPORTED } from "@/lib/speech";
import { addVoiceNote, finalizeBill, saveBill, shareUnclaimed, toggleClaim } from "@/app/actions/bills";
import { Avatar, Button, Card, List, SectionTitle, Select, Skeleton, buttonClass } from "./ui";
import { AnimatedMoney, Collapse, Segmented, Sheet, Stamp } from "./motion";
import { toast } from "./toast";
import { VoiceNote } from "./voice-note";

const fetcher = (u: string) => fetch(u).then((r) => r.json());
const STEPS = ["items", "people", "claims", "result"] as const;
type Step = (typeof STEPS)[number];
const STEP_LABEL: Record<Step, string> = { items: "Items", people: "People", claims: "Who had what", result: "Pay" };

/* Direction of travel between steps, so content slides the way you're going. */
const Dir = createContext(1);

function StepBody({ children }: { children: React.ReactNode }) {
  const dir = useContext(Dir);
  return (
    <motion.div initial={{ x: dir * 28 }} animate={{ x: 0 }} transition={{ type: "spring", stiffness: 380, damping: 36 }} className="flex flex-col gap-6 p-4 pb-44">
      {children}
    </motion.div>
  );
}

/** Fixed footer for each step's main action. Lives outside the sliding body so it never jumps. */
function ActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-(--col) lg:left-64">
      <div className="border-t border-line bg-bg/90 px-4 pt-3 backdrop-blur-xl" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        {children}
      </div>
    </div>
  );
}

function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" | "ok" }) {
  const styles = { info: "bg-chip text-ink", warn: "bg-brand-soft text-brand-ink", ok: "bg-owed/10 text-owed" }[tone];
  const Icon = tone === "warn" ? AlertTriangle : tone === "ok" ? Check : Info;
  return (
    <div className={`flex gap-2.5 rounded-xl px-3.5 py-3 text-sm leading-snug ${styles}`}>
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function SplitFlow({
  initial,
  initialStep,
  note,
  signedIn,
  groups,
  contacts = [],
}: {
  initial: BillState;
  initialStep: Step;
  note?: string | null;
  signedIn: boolean;
  groups: { id: string; name: string }[];
  contacts?: Contact[];
}) {
  const token = initial.token;
  const { data, mutate } = useSWR<BillState>(`/api/bills/${token}`, fetcher, { fallbackData: initial, refreshInterval: 2000 });
  const state = data && "token" in data ? data : initial;
  const [nav, setNav] = useState<{ step: Step; dir: number }>({ step: initial.status === "final" ? "result" : initialStep, dir: 1 });
  const step = nav.step;
  const idx = STEPS.indexOf(step);
  const go = (s: Step) => {
    if (s === step) return;
    setNav({ step: s, dir: STEPS.indexOf(s) > idx ? 1 : -1 });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex flex-1 flex-col">
      <nav aria-label="Steps" className="sticky top-14 z-10 bg-bg/85 px-4 pb-3 pt-1 backdrop-blur-xl">
        <ol className="grid grid-cols-4 gap-2">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button onClick={() => go(s)} aria-current={i === idx ? "step" : undefined} className="group flex w-full flex-col gap-1.5 text-left">
                <span className="relative h-1 overflow-hidden rounded-full bg-line">
                  <motion.span
                    className="absolute inset-0 origin-left rounded-full bg-brand"
                    initial={false}
                    animate={{ scaleX: i <= idx ? 1 : 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 32, delay: i <= idx ? i * 0.04 : 0 }}
                  />
                </span>
                <span className={`truncate text-xs font-medium transition-colors duration-200 ${i === idx ? "text-ink" : "text-muted group-hover:text-ink"}`}>{STEP_LABEL[s]}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <Dir.Provider value={nav.dir}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.13 }} className="flex flex-1 flex-col">
            {step === "items" && (
              <ItemsStep
                state={state}
                note={note}
                onSaved={(s) => {
                  mutate(s, false);
                  go("people");
                }}
              />
            )}
            {step === "people" && (
              <PeopleStep
                state={state}
                contacts={contacts}
                groupName={groups.find((g) => g.id === state.groupId)?.name}
                onSaved={(s) => {
                  mutate(s, false);
                  go("claims");
                }}
              />
            )}
            {step === "claims" && <ClaimsStep state={state} refresh={() => mutate()} setLocal={(s) => mutate(s, { revalidate: false })} onNext={() => go("result")} />}
            {step === "result" && <ResultStep state={state} signedIn={signedIn} groups={groups} />}
          </motion.div>
        </AnimatePresence>
      </Dir.Provider>
    </div>
  );
}

/* ---------------- Step 1: items (the receipt) ---------------- */

const CATS: ItemCategory[] = ["food", "beverage", "liquor", "other"];
const SCOPES: { v: Scope; l: string }[] = [
  { v: "all", l: "everything" },
  { v: "food", l: "food" },
  { v: "nonliquor", l: "all but liquor" },
  { v: "liquor", l: "liquor" },
  { v: "beverage", l: "drinks" },
];

function rupees(p: number) {
  return p ? (p / 100).toFixed(2) : "";
}

function Dashed() {
  return <div className="my-3 border-t border-dashed border-line" />;
}

function AmountField({ value, onChange, label, className = "" }: { value: number; onChange: (p: number) => void; label: string; className?: string }) {
  return (
    <label className={`flex shrink-0 items-center font-mono text-[15px] ${className}`}>
      <span className="text-muted">₹</span>
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        aria-label={label}
        defaultValue={rupees(value)}
        onChange={(e) => onChange(toPaise(e.target.value))}
        className="field-quiet money w-24 px-1.5 py-1 text-right"
      />
    </label>
  );
}

const rowMotion = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: "auto" },
  exit: { opacity: 0, height: 0 },
  transition: { type: "spring" as const, stiffness: 420, damping: 40 },
};

function ReconcileBadge({ status, diff }: { status: "ok" | "off" | "none"; diff: number }) {
  return (
    <span className="relative flex min-w-0 items-center overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={status}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ type: "spring", stiffness: 500, damping: 36 }}
          className={`flex items-center gap-1.5 truncate font-medium ${status === "ok" ? "text-owed" : status === "off" ? "text-brand-ink" : "text-muted"}`}
        >
          {status === "ok" && (
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden className="shrink-0">
              <circle cx="12" cy="12" r="11" fill="currentColor" opacity=".14" />
              <motion.path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, ease: "easeOut", delay: 0.05 }} />
            </svg>
          )}
          {status === "off" && <AlertTriangle size={15} className="shrink-0" />}
          {status === "ok" ? "Matches the printed total" : status === "off" ? `Off by ${formatMoney(Math.abs(diff))}` : "Add the printed total to check"}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

const SOURCE: Record<string, { text: string; Icon: typeof Sparkles }> = {
  device: { text: "Read on your phone · free", Icon: ScanText },
  ai: { text: "Read by Claude Haiku 5.5", Icon: Sparkles },
  cache: { text: "Same photo as before · free", Icon: ScanText },
  sample: { text: "Sample bill · free", Icon: Sparkles },
  mock: { text: "Test mode sample · free", Icon: Sparkles },
  manual: { text: "Typed in by hand", Icon: ScanText },
};

function ItemsStep({ state, note, onSaved }: { state: BillState; note?: string | null; onSaved: (s: BillState) => void }) {
  const [bill, setBill] = useState<Bill>(state.bill);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const total = billTotal(bill);
  const ok = reconciles(bill);
  const diff = bill.printedTotal != null ? total - bill.printedTotal : 0;
  const source = SOURCE[state.ocrSource ?? "manual"] ?? SOURCE.manual;

  const setItem = (i: number, p: Partial<BillItem>) => setBill((b) => ({ ...b, items: b.items.map((it, k) => (k === i ? { ...it, ...p } : it)) }));
  const setCharge = (i: number, p: Partial<BillCharge>) => setBill((b) => ({ ...b, charges: b.charges.map((c, k) => (k === i ? { ...c, ...p } : c)) }));
  const nextId = (prefix: string, list: { id: string }[]) => `${prefix}${Math.max(0, ...list.map((x) => parseInt(x.id.slice(1)) || 0)) + 1}`;

  async function save() {
    setSaving(true);
    setErr(null);
    try {
      const clean: Bill = { ...bill, items: bill.items.filter((i) => i.name.trim() && i.amount > 0) };
      if (!clean.items.length) throw new Error("Add at least one item with a price.");
      if (clean.printedTotal == null || clean.printedTotal <= 0) clean.printedTotal = billTotal(clean);
      onSaved(await saveBill(state.token, { bill: clean }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <StepBody>
        {note && <Notice tone="warn">{note}</Notice>}
        <div className="receipt-wrap">
          <div className="rounded-t-2xl bg-card px-3 pb-3 pt-5 sm:px-4">
            <div className="px-1 text-center">
              <input
                value={bill.restaurant ?? ""}
                onChange={(e) => setBill({ ...bill, restaurant: e.target.value })}
                placeholder="Restaurant name"
                aria-label="Restaurant name"
                className="field-quiet w-full px-2 py-1 text-center font-mono text-lg font-semibold uppercase tracking-[0.08em]"
              />
              <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted">
                <source.Icon size={13} /> {source.text}
              </p>
            </div>
            <Dashed />

            <ul>
              <AnimatePresence initial={false}>
                {bill.items.map((it, i) => (
                  <motion.li key={it.id} {...rowMotion} className="overflow-hidden">
                    <div className="flex items-start gap-1 py-1.5">
                      <div className="min-w-0 flex-1">
                        <input value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder="Item name" aria-label="Item name" className="field-quiet w-full px-2 py-1 font-medium" />
                        <div className="flex items-center gap-0.5 px-1 text-xs text-muted">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            aria-label={`Quantity of ${it.name || "item"}`}
                            value={it.qty}
                            onChange={(e) => setItem(i, { qty: Math.max(1, parseInt(e.target.value) || 1) })}
                            className="field-quiet w-9 px-1 py-0.5 text-center tabular"
                          />
                          <span aria-hidden>×</span>
                          <select value={it.category} aria-label="Category" onChange={(e) => setItem(i, { category: e.target.value as ItemCategory })} className="field-quiet cursor-pointer px-1 py-0.5">
                            {CATS.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <AmountField value={it.amount} label={`Price of ${it.name || "item"}`} onChange={(p) => setItem(i, { amount: p })} />
                      <button
                        aria-label={`Remove ${it.name || "item"}`}
                        onClick={() => setBill({ ...bill, items: bill.items.filter((_, k) => k !== i) })}
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted/70 transition-colors hover:bg-chip hover:text-owe"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            <button
              onClick={() => setBill({ ...bill, items: [...bill.items, { id: nextId("i", bill.items), name: "", qty: 1, amount: 0, category: "food" }] })}
              className="mt-1 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-soft"
            >
              <Plus size={16} /> Add item
            </button>

            <Dashed />
            <ul>
              <AnimatePresence initial={false}>
                {bill.charges.map((c, i) => (
                  <motion.li key={c.id} {...rowMotion} className="overflow-hidden">
                    <div className="flex items-center gap-1 py-1">
                      <div className="min-w-0 flex-1">
                        <input value={c.label} aria-label="Charge name" onChange={(e) => setCharge(i, { label: e.target.value })} className="field-quiet w-full px-2 py-0.5 text-sm font-medium" />
                        <select value={c.appliesTo} aria-label="Applies to" onChange={(e) => setCharge(i, { appliesTo: e.target.value as Scope })} className="field-quiet ml-1 cursor-pointer px-1 py-0.5 text-xs text-muted">
                          {SCOPES.map((s) => (
                            <option key={s.v} value={s.v}>
                              on {s.l}
                            </option>
                          ))}
                        </select>
                      </div>
                      <AmountField value={c.amount} label={`${c.label} amount`} onChange={(p) => setCharge(i, { amount: p })} />
                      <button aria-label={`Remove ${c.label}`} onClick={() => setBill({ ...bill, charges: bill.charges.filter((_, k) => k !== i) })} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted/70 transition-colors hover:bg-chip hover:text-owe">
                        <X size={15} />
                      </button>
                    </div>
                  </motion.li>
                ))}
                {bill.discounts.map((d, i) => (
                  <motion.li key={d.id} {...rowMotion} className="overflow-hidden">
                    <div className="flex items-center gap-1 py-1">
                      <div className="min-w-0 flex-1">
                        <input value={d.label} aria-label="Discount name" onChange={(e) => setBill({ ...bill, discounts: bill.discounts.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} className="field-quiet w-full px-2 py-0.5 text-sm font-medium text-owed" />
                        <select value={d.appliesTo} aria-label="Applies to" onChange={(e) => setBill({ ...bill, discounts: bill.discounts.map((x, k) => (k === i ? { ...x, appliesTo: e.target.value as Scope } : x)) })} className="field-quiet ml-1 cursor-pointer px-1 py-0.5 text-xs text-muted">
                          {SCOPES.map((s) => (
                            <option key={s.v} value={s.v}>
                              on {s.l}
                            </option>
                          ))}
                        </select>
                      </div>
                      <span className="font-mono text-owed">−</span>
                      <AmountField value={d.amount} label={`${d.label} amount`} onChange={(p) => setBill({ ...bill, discounts: bill.discounts.map((x, k) => (k === i ? { ...x, amount: p } : x)) })} />
                      <button aria-label={`Remove ${d.label}`} onClick={() => setBill({ ...bill, discounts: bill.discounts.filter((_, k) => k !== i) })} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted/70 transition-colors hover:bg-chip hover:text-owe">
                        <X size={15} />
                      </button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            <div className="mt-1 flex flex-wrap gap-1">
              <button
                onClick={() => setBill({ ...bill, charges: [...bill.charges, { id: nextId("c", bill.charges), kind: "other", label: "Tax or charge", amount: 0, appliesTo: "all" }] })}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-soft"
              >
                <Plus size={16} /> Tax or charge
              </button>
              <button
                onClick={() => setBill({ ...bill, discounts: [...bill.discounts, { id: nextId("d", bill.discounts), label: "Discount", amount: 0, appliesTo: "all" }] })}
                className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-soft"
              >
                <Plus size={16} /> Discount
              </button>
            </div>

            <Dashed />
            <div className="flex items-center gap-2 px-2 py-0.5 text-sm">
              <span className="text-muted">Round off</span>
              <span className="leader" />
              <label className="flex items-center font-mono">
                <span className="text-muted">₹</span>
                <input type="number" inputMode="decimal" step="0.01" aria-label="Round off" defaultValue={bill.roundOff ? fromPaise(bill.roundOff) : ""} onChange={(e) => setBill({ ...bill, roundOff: toPaise(e.target.value) })} className="field-quiet money w-20 px-1.5 py-1 text-right" />
              </label>
            </div>
            <div className="flex items-center gap-2 px-2 py-0.5">
              <span className="font-semibold">Printed total</span>
              <span className="leader" />
              <label className="flex items-center font-mono font-semibold">
                <span className="text-muted">₹</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  aria-label="Printed total"
                  defaultValue={bill.printedTotal ? fromPaise(bill.printedTotal) : ""}
                  onChange={(e) => setBill({ ...bill, printedTotal: e.target.value ? toPaise(e.target.value) : null })}
                  className="field-quiet money w-24 px-1.5 py-1 text-right"
                />
              </label>
            </div>
          </div>
          <div className="receipt-edge" />
        </div>
      </StepBody>

      <ActionBar>
        <div className="mb-3 flex items-center justify-between gap-3 text-sm">
          <ReconcileBadge status={bill.printedTotal ? (ok ? "ok" : "off") : "none"} diff={diff} />
          <AnimatedMoney value={total} className="shrink-0 font-semibold" />
        </div>
        {err && (
          <p role="alert" className="mb-2 text-sm text-owe">
            {err}
          </p>
        )}
        <Button className="w-full" size="lg" onClick={save} loading={saving}>
          Continue <ArrowRight size={18} />
        </Button>
      </ActionBar>
    </>
  );
}

/* ---------------- Step 2: people, payers, tip ---------------- */

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** QR + link for friends to join this split on their own phone, with a live row of who's in. */
function JoinQrSheet({ open, onClose, token, people }: { open: boolean; onClose: () => void; token: string; people: BillParticipant[] }) {
  const [qr, setQr] = useState<string | null>(null);
  const joinUrl = typeof window !== "undefined" ? `${window.location.origin}/s/${token}` : "";
  useEffect(() => {
    if (open && !qr && joinUrl) QRCode.toDataURL(joinUrl, { margin: 1, width: 360 }).then(setQr);
  }, [open, qr, joinUrl]);
  return (
    <Sheet open={open} onClose={onClose} title="Join on your own phone">
      <div className="flex flex-col items-center gap-4 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr ? <img src={qr} alt="QR code to join this split" className="aspect-square w-60 rounded-2xl bg-white p-3 shadow-card" /> : <Skeleton className="aspect-square w-60 rounded-2xl" />}
        <p className="max-w-xs text-sm text-muted">Friends scan this, type their name and say what they had. No account or app needed.</p>
        <div aria-live="polite" className="flex flex-col items-center gap-2">
          <div className="flex items-center -space-x-2">
            <AnimatePresence initial={false}>
              {people.map((p) => (
                <motion.span key={p.id} layout initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 520, damping: 26 }} title={p.name}>
                  <Avatar name={p.name} size={30} className="ring-2 ring-card" />
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
          <p className="text-xs text-muted">
            {people.length} {people.length === 1 ? "person" : "people"} in so far · updates live
          </p>
        </div>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            navigator.clipboard
              ?.writeText(joinUrl)
              .then(() => toast("Join link copied"))
              .catch(() => toast("Couldn't copy the link", "warn"))
          }
        >
          <Copy size={16} /> Copy link
        </Button>
      </div>
    </Sheet>
  );
}

function PeopleStep({ state, contacts, groupName, onSaved }: { state: BillState; contacts: Contact[]; groupName?: string; onSaved: (s: BillState) => void }) {
  const [people, setPeople] = useState<BillParticipant[]>(state.participants);
  const [removed, setRemoved] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [multi, setMulti] = useState(Object.keys(state.payers).length > 1);
  const [payer, setPayer] = useState<string>(Object.keys(state.payers)[0] ?? state.participants[0]?.id);
  const [payers, setPayers] = useState<Record<string, number>>(state.payers);
  const [tip, setTip] = useState(state.tip);
  const [qrOpen, setQrOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const total = billTotal(state.bill) + tip.amount;
  const assigned = people.reduce((a, p) => a + (payers[p.id] ?? 0), 0);
  const hostId = people[0]?.id;

  // Friends who join from their phone show up here live (the list polls every 2 s).
  useEffect(() => {
    const onServer = new Set(state.participants.map((p) => p.id));
    const fresh = state.participants.filter((p) => !removed.includes(p.id) && !people.some((x) => x.id === p.id));
    if (!fresh.length) return;
    const next = [...people];
    const remap: Record<string, string> = {};
    for (const f of fresh) {
      // The host typed the same name a moment ago: keep the person who joined, not a duplicate.
      const i = next.findIndex((x) => !onServer.has(x.id) && sameName(x.name, f.name));
      if (i >= 0) {
        remap[next[i].id] = f.id;
        next[i] = { ...f, upiId: f.upiId || next[i].upiId, userId: f.userId ?? next[i].userId };
      } else next.push(f);
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPeople(next);
    if (Object.keys(remap).length) {
      setPayer((cur) => remap[cur] ?? cur);
      setPayers((cur) => Object.fromEntries(Object.entries(cur).map(([k, v]) => [remap[k] ?? k, v])));
    }
    for (const f of fresh) toast(`${f.name} joined`);
  }, [state.participants, people, removed]);

  function addPerson(p: Omit<BillParticipant, "id">) {
    setPeople((cur) => [...cur, { id: `p_${Math.random().toString(36).slice(2, 10)}`, ...p }]);
  }

  function removePerson(id: string) {
    if (id === hostId) return;
    setPeople((cur) => cur.filter((x) => x.id !== id));
    if (state.participants.some((p) => p.id === id)) setRemoved((r) => [...r, id]);
  }

  function add() {
    const n = name.trim();
    if (!n) return;
    addPerson({ name: n, upiId: null });
    setName("");
  }

  const inBill = (c: Contact) => people.find((p) => (c.userId ? p.userId === c.userId : sameName(p.name, c.name)));
  function toggleContact(c: Contact) {
    const existing = inBill(c);
    if (existing) return removePerson(existing.id);
    // Account holders are matched by account, so a short first name is safe; plain names must stay exact.
    const short = firstName(c.name);
    const label = c.userId && !people.some((p) => sameName(p.name, short)) ? short : c.name;
    addPerson({ name: label, upiId: c.upiId, userId: c.userId });
  }

  async function save() {
    setErr(null);
    let p: Record<string, number>;
    if (multi) {
      p = Object.fromEntries(Object.entries(payers).filter(([id, v]) => v > 0 && people.some((x) => x.id === id)));
      const sum = Object.values(p).reduce((a, b) => a + b, 0);
      if (sum !== total) return setErr(`Payments add up to ${formatMoney(sum)}, but the bill is ${formatMoney(total)}.`);
    } else {
      p = { [payer && people.some((x) => x.id === payer) ? payer : people[0].id]: total };
    }
    if (people.length < 2) return setErr("Add at least one more person, or let friends join with the QR code.");
    setSaving(true);
    try {
      onSaved(await saveBill(state.token, { participants: people, payers: p, tip, removed }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  const fromGroup = contacts.some((c) => c.from === "group");

  return (
    <>
      <StepBody>
        <section className="flex flex-col gap-2.5">
          <SectionTitle>Who&apos;s splitting</SectionTitle>
          <List>
            <AnimatePresence initial={false}>
              {people.map((p) => (
                <motion.div key={p.id} {...rowMotion} className="overflow-hidden">
                  <div className="flex items-center gap-3 py-2.5 pl-4 pr-2">
                    <Avatar name={p.name || "?"} size={38} />
                    <div className="min-w-0 flex-1">
                      <input value={p.name} aria-label="Name" onChange={(e) => setPeople(people.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))} className="field-quiet -ml-2 w-full px-2 py-0.5 font-medium" />
                      <input
                        value={p.upiId ?? ""}
                        aria-label={p.name === "You" ? "Your UPI ID" : `${p.name}'s UPI ID`}
                        onChange={(e) => setPeople(people.map((x) => (x.id === p.id ? { ...x, upiId: e.target.value } : x)))}
                        placeholder="UPI ID, to receive money"
                        autoCapitalize="none"
                        className="field-quiet -ml-2 w-full px-2 py-0.5 text-sm text-muted"
                      />
                    </div>
                    {p.id !== hostId && (
                      <button aria-label={`Remove ${p.name}`} onClick={() => removePerson(p.id)} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted/70 transition-colors hover:bg-chip hover:text-owe">
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
              className="flex items-center gap-3 py-2.5 pl-4 pr-2.5"
            >
              <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-line text-muted">
                <Plus size={16} />
              </span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add someone by name" aria-label="Add a person" className="field-quiet -ml-2 min-w-0 flex-1 px-2 py-1.5" />
              <Button type="submit" size="sm" variant="soft" disabled={!name.trim()}>
                Add
              </Button>
            </form>
          </List>

          {contacts.length > 0 && (
            <div className="mt-1.5 flex flex-col gap-2">
              <p className="px-1 text-[13px] text-muted">{fromGroup && groupName ? `Tap to add from ${groupName} and your friends` : "Tap to add your friends"}</p>
              <div role="group" aria-label="Add friends" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-0.5">
                {contacts.map((c) => {
                  const on = Boolean(inBill(c));
                  return (
                    <button
                      key={c.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleContact(c)}
                      className={`flex shrink-0 items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-3 text-sm font-medium transition-[background-color,color,box-shadow,transform] duration-150 active:scale-95 ${on ? "bg-brand-soft text-brand-ink shadow-[0_0_0_1.5px_var(--brand)]" : "bg-card text-ink shadow-card hover:bg-chip"}`}
                    >
                      <span className="relative">
                        <Avatar name={c.name} size={26} />
                        <AnimatePresence>
                          {on && (
                            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 700, damping: 26 }} className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-brand text-white ring-2 ring-card">
                              <Check size={10} strokeWidth={4} />
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </span>
                      {firstName(c.name)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="mt-1.5 flex w-full items-center gap-3 rounded-2xl bg-card p-3 pr-4 text-left shadow-card transition-[background-color,transform] duration-150 hover:bg-chip/60 active:scale-[0.99]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
              <QrCode size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">Let friends join from their phone</span>
              <span className="block text-sm text-muted">They scan, type their name and pop up here</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-brand-ink">Show QR</span>
          </button>
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Who paid the bill</SectionTitle>
          <Segmented
            label="Who paid"
            value={multi ? "many" : "one"}
            onChange={(v) => setMulti(v === "many")}
            options={[
              { value: "one", label: "One person" },
              { value: "many", label: "Several people" },
            ]}
          />
          {!multi ? (
            <div role="radiogroup" aria-label="Paid by" className="flex flex-wrap gap-2 pt-1">
              {people.map((p) => {
                const on = payer === p.id;
                return (
                  <button
                    key={p.id}
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPayer(p.id)}
                    className={`relative isolate flex items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-3 text-sm font-medium transition-[color,transform] duration-150 active:scale-[0.97] ${on ? "text-ink" : "text-muted hover:text-ink"}`}
                  >
                    <span className="absolute inset-0 -z-20 rounded-xl bg-card shadow-card" />
                    {on && <motion.span layoutId="payer-ring" className="absolute inset-0 -z-10 rounded-xl shadow-[0_0_0_2px_var(--brand)]" transition={{ type: "spring", stiffness: 520, damping: 38 }} />}
                    <Avatar name={p.name || "?"} size={26} />
                    {p.name || "Unnamed"}
                  </button>
                );
              })}
            </div>
          ) : (
            <List>
              {people.map((p) => (
                <label key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar name={p.name || "?"} size={28} />
                  <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                  <span className="font-mono text-muted">₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    aria-label={`${p.name} paid`}
                    defaultValue={payers[p.id] ? fromPaise(payers[p.id]) : ""}
                    onChange={(e) => setPayers({ ...payers, [p.id]: toPaise(e.target.value) })}
                    className="field money h-10 w-28 px-3 text-right"
                  />
                </label>
              ))}
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="text-muted">{total - assigned === 0 ? "All paid for" : total - assigned > 0 ? "Still to assign" : "Over by"}</span>
                <AnimatedMoney value={Math.abs(total - assigned)} className={`font-semibold ${total - assigned === 0 ? "text-owed" : total - assigned < 0 ? "text-owe" : ""}`} />
              </div>
            </List>
          )}
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>
            Tip <span className="font-normal text-muted/80">· optional</span>
          </SectionTitle>
          <Card className="flex flex-col gap-3">
            <label className="flex items-center gap-3">
              <span className="flex-1 font-medium">Tip amount</span>
              <span className="font-mono text-muted">₹</span>
              <input type="number" inputMode="decimal" step="0.01" aria-label="Tip amount" defaultValue={tip.amount ? fromPaise(tip.amount) : ""} onChange={(e) => setTip({ ...tip, amount: toPaise(e.target.value) })} className="field money h-10 w-28 px-3 text-right" />
            </label>
            <Segmented
              size="sm"
              label="How to split the tip"
              value={tip.mode}
              onChange={(m) => setTip({ ...tip, mode: m })}
              options={[
                { value: "equal", label: "Split equally" },
                { value: "proportional", label: "By what they ate" },
              ]}
            />
          </Card>
        </section>
      </StepBody>

      <JoinQrSheet open={qrOpen} onClose={() => setQrOpen(false)} token={state.token} people={people} />

      <ActionBar>
        <div className="mb-3 flex items-center justify-between text-sm">
          <span className="text-muted">
            {people.length} {people.length === 1 ? "person" : "people"}
            {tip.amount > 0 ? " · tip included" : ""}
          </span>
          <AnimatedMoney value={total} className="font-semibold" />
        </div>
        {err && (
          <p role="alert" className="mb-2 text-sm text-owe">
            {err}
          </p>
        )}
        <Button className="w-full" size="lg" onClick={save} loading={saving}>
          Continue <ArrowRight size={18} />
        </Button>
      </ActionBar>
    </>
  );
}

/* ---------------- Step 3: voice notes + tap to claim ---------------- */

function fractionLabel(f: number | null) {
  if (f == null) return "";
  if (Math.abs(f - 0.5) < 0.01) return "½ ";
  if (Math.abs(f - 1 / 3) < 0.01) return "⅓ ";
  if (Math.abs(f - 0.25) < 0.01) return "¼ ";
  if (Math.abs(f - 2 / 3) < 0.01) return "⅔ ";
  if (Math.abs(f - 0.75) < 0.01) return "¾ ";
  if (f >= 0.999) return "";
  return `${Math.round(f * 100)}% `;
}

function ClaimsStep({ state, refresh, setLocal, onNext }: { state: BillState; refresh: () => void; setLocal: (s: BillState) => void; onNext: () => void }) {
  const speech = useSpeechSupported();
  const [active, setActive] = useState(state.participants[0]?.id);
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const activePerson = state.participants.find((p) => p.id === active) ?? state.participants[0];
  const split = useMemo(() => computeSplit(state.bill, state.participants, state.claims, state.tip), [state]);
  const unclaimed = state.bill.items.filter((i) => !state.claims.some((c) => c.itemId === i.id));
  const activeShare = split.people.find((p) => p.participantId === activePerson?.id)?.total ?? 0;
  const isYou = activePerson?.name === "You";

  const onVoice = useCallback(
    async (text: string) => {
      if (!activePerson) return;
      setBusy(true);
      setFeedback(null);
      try {
        const r = await addVoiceNote(state.token, activePerson.id, text);
        const names = r.matched.map((m) => `${fractionLabel(m.fraction)}${m.name}`).join(", ");
        if (r.unresolved.length)
          setFeedback({ text: `${names ? `Got ${names}. ` : ""}Couldn't place “${r.unresolved.join("”, “")}”. Tap the items below instead.${r.aiNote ? ` ${r.aiNote}` : ""}`, tone: "warn" });
        else setFeedback({ text: names ? `Got it: ${names}${r.usedAI ? " (with a little AI help)" : ""}` : "Nothing on the bill matched. Try again, or tap the items.", tone: names ? "ok" : "warn" });
        if (navigator.vibrate) navigator.vibrate(30);
        // move to the next person who hasn't spoken
        const next = state.participants.find((p) => p.id !== activePerson.id && !state.transcripts[p.id]);
        if (next && !r.unresolved.length) setActive(next.id);
        refresh();
      } catch (e) {
        setFeedback({ text: e instanceof Error ? e.message : "Couldn't save that.", tone: "warn" });
      } finally {
        setBusy(false);
      }
    },
    [activePerson, state.token, state.participants, state.transcripts, refresh],
  );

  return (
    <>
      <StepBody>
        <div role="tablist" aria-label="Whose turn" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-1">
          {state.participants.map((p) => {
            const on = activePerson?.id === p.id;
            const spoke = Boolean(state.transcripts[p.id]) || state.claims.some((c) => c.participantId === p.id);
            return (
              <button key={p.id} role="tab" aria-selected={on} onClick={() => setActive(p.id)} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 rounded-xl py-1 transition-transform duration-150 active:scale-95">
                <span className="relative">
                  {on && <motion.span layoutId="claimant-ring" className="absolute -inset-[5px] rounded-full shadow-[0_0_0_2px_var(--brand)]" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                  <Avatar name={p.name} size={46} className={`transition-opacity duration-200 ${on ? "" : "opacity-75"}`} />
                  <AnimatePresence>
                    {spoke && (
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-owed text-white ring-2 ring-bg">
                        <Check size={11} strokeWidth={3.5} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
                <span className={`max-w-full truncate text-xs transition-colors ${on ? "font-semibold text-ink" : "text-muted"}`}>{p.name}</span>
              </button>
            );
          })}
        </div>

        {speech === true && (
          <Card className="flex flex-col items-center gap-3 px-4 pb-5 pt-5">
            <p className="text-sm text-muted">
              {isYou ? (
                "Your turn: say what you had"
              ) : (
                <>
                  Pass the phone to <span className="font-semibold text-ink">{activePerson?.name}</span>
                </>
              )}
            </p>
            <VoiceNote key={activePerson?.id} onDone={onVoice} busy={busy} />
            {state.transcripts[activePerson?.id ?? ""] && !busy && <p className="max-w-sm text-center text-xs text-muted">Last note: “{state.transcripts[activePerson!.id]}”</p>}
          </Card>
        )}
        {speech === null && <Skeleton className="h-60 rounded-2xl" />}
        {speech === false && <Notice>{VOICE_UNSUPPORTED}</Notice>}
        <AnimatePresence initial={false} mode="popLayout">
          {feedback && (
            <motion.div key={feedback.text} initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} aria-live="polite">
              <Notice tone={feedback.tone}>{feedback.text}</Notice>
            </motion.div>
          )}
        </AnimatePresence>

        <section className="flex flex-col gap-2.5">
          <SectionTitle
            action={
              <button onClick={() => setQrOpen(true)} className="flex items-center gap-1.5 rounded-md text-[13px] font-medium text-brand-ink underline-offset-4 hover:underline">
                <QrCode size={15} /> Join on their phone
              </button>
            }
          >
            Tap what {isYou ? "you" : activePerson?.name} had
          </SectionTitle>
          <List>
            {state.bill.items.map((it) => {
              const cs = state.claims.filter((c) => c.itemId === it.id);
              const mine = cs.some((c) => c.participantId === active);
              return (
                <button
                  key={it.id}
                  aria-pressed={mine}
                  onClick={async () => {
                    if (navigator.vibrate) navigator.vibrate(15);
                    const who = active!;
                    const claims = mine
                      ? state.claims.filter((c) => !(c.participantId === who && c.itemId === it.id))
                      : [...state.claims, { participantId: who, itemId: it.id, fraction: null, by: who, src: "tap" as const }];
                    setLocal({ ...state, claims }); // instant feedback; the server copy follows
                    await toggleClaim(state.token, who, it.id);
                    refresh();
                  }}
                  className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors duration-200 ${mine ? "bg-brand-soft" : "hover:bg-chip/60 active:bg-chip"}`}
                >
                  <span className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md border-[1.5px] transition-colors duration-200 ${mine ? "border-brand bg-brand text-white" : "border-line bg-card"}`}>
                    <motion.span initial={false} animate={{ scale: mine ? 1 : 0.3, opacity: mine ? 1 : 0 }} transition={{ type: "spring", stiffness: 700, damping: 28 }} className="flex">
                      <Check size={14} strokeWidth={3.2} />
                    </motion.span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {it.name}
                      {it.qty > 1 && <span className="text-muted"> ×{it.qty}</span>}
                    </p>
                    <div className="mt-1 flex min-h-5 flex-wrap items-center gap-1">
                      <AnimatePresence initial={false} mode="popLayout">
                        {cs.length === 0 ? (
                          <motion.span key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-xs text-muted">
                            Nobody yet
                          </motion.span>
                        ) : (
                          cs.map((c) => {
                            const p = state.participants.find((x) => x.id === c.participantId);
                            return p ? (
                              <motion.span
                                key={c.participantId}
                                layout
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.5, opacity: 0 }}
                                transition={{ type: "spring", stiffness: 600, damping: 30 }}
                                className="flex items-center gap-1 rounded-md bg-card py-0.5 pl-0.5 pr-1.5 text-xs font-medium shadow-card"
                              >
                                <Avatar name={p.name} size={16} />
                                {fractionLabel(c.fraction)}
                                {p.name}
                              </motion.span>
                            ) : null;
                          })
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                  <span className="money shrink-0 text-[15px]">{formatMoney(it.amount)}</span>
                </button>
              );
            })}
          </List>
        </section>
      </StepBody>

      <JoinQrSheet open={qrOpen} onClose={() => setQrOpen(false)} token={state.token} people={state.participants} />

      <ActionBar>
        <div className="mb-3 flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            {activePerson && <Avatar name={activePerson.name} size={22} />}
            <span className="truncate text-muted">{isYou ? "Your" : `${activePerson?.name}'s`} share so far</span>
          </span>
          <AnimatedMoney value={activeShare} className="shrink-0 text-base font-semibold" />
        </div>
        <AnimatePresence initial={false}>
          {unclaimed.length > 0 && (
            <motion.div key="unclaimed" {...rowMotion} className="overflow-hidden">
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-brand-soft px-3 py-2 text-sm">
                <span className="text-brand-ink">
                  {unclaimed.length} item{unclaimed.length > 1 ? "s" : ""} not claimed yet
                </span>
                <button
                  disabled={sharing}
                  onClick={async () => {
                    setSharing(true);
                    await shareUnclaimed(state.token);
                    refresh();
                    setSharing(false);
                    toast("Shared between everyone");
                  }}
                  className="shrink-0 font-semibold text-brand-ink underline-offset-4 hover:underline disabled:opacity-50"
                >
                  {sharing ? "Sharing…" : "Split between everyone"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {split.overclaimedItemIds.length > 0 && <p className="mb-2 text-sm text-brand-ink">Some items are claimed more than once; shares are scaled to fit.</p>}
        <Button className="w-full" size="lg" onClick={onNext}>
          See the split <ArrowRight size={18} />
        </Button>
      </ActionBar>
    </>
  );
}

/* ---------------- Step 4: result + pay ---------------- */

function ResultStep({ state, signedIn, groups }: { state: BillState; signedIn: boolean; groups: { id: string; name: string }[] }) {
  const router = useRouter();
  const split = useMemo(() => computeSplit(state.bill, state.participants, state.claims, state.tip), [state]);
  const [open, setOpen] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string>(state.groupId ?? "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const eq = equalSplit(split.grandTotal, state.participants.length);
  const payers = Object.keys(state.payers).length ? state.payers : { [state.participants[0].id]: split.grandTotal };
  const net: Record<string, number> = {};
  for (const p of split.people) net[p.participantId] = (payers[p.participantId] ?? 0) - p.total;
  const transfers = simplifyDebts(net);
  const nameOf = (id: string) => state.participants.find((p) => p.id === id)?.name ?? "?";
  const upiOf = (id: string) => state.participants.find((p) => p.id === id)?.upiId ?? null;
  // Who would quietly overpay if the bill were split equally?
  const worst = split.people.map((p, j) => ({ name: p.name, diff: eq[j] - p.total })).sort((a, b) => b.diff - a.diff)[0];

  const summary = useMemo(() => {
    const lines = [`🧾 ${state.bill.restaurant || "Bill"}: ${formatMoney(split.grandTotal)} — split with Go Dutch`];
    for (const p of split.people) lines.push(`• ${p.name}: ${formatMoney(p.total)}`);
    if (transfers.length) {
      lines.push("", "To settle:");
      for (const t of transfers) lines.push(`${nameOf(t.from)} → ${nameOf(t.to)}: ${formatMoney(t.amount)}${upiOf(t.to) ? ` (UPI: ${upiOf(t.to)})` : ""}`);
    }
    return lines.join("\n");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [split, transfers.length]);

  async function save() {
    setSaving(true);
    setErr(null);
    try {
      const r = await finalizeBill(state.token, groupId || null);
      toast(r.groupId ? `Saved to ${groups.find((g) => g.id === r.groupId)?.name ?? "the group"}` : "Saved to your activity");
      router.push(r.groupId ? `/groups/${r.groupId}` : `/activity`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
      setSaving(false);
    }
  }

  return (
    <>
      <StepBody>
        <div className="receipt-wrap">
          <div className="relative rounded-t-2xl bg-card px-5 pb-4 pt-6">
            <div className="absolute right-5 top-6">
              <Stamp>
                Split
                <br />
                exactly
              </Stamp>
            </div>
            <p className="pr-24 font-mono text-xs font-medium uppercase tracking-[0.14em] text-muted">{state.bill.restaurant || "Bill"}</p>
            <p className="mt-3 text-[13px] text-muted">Total</p>
            <AnimatedMoney value={split.grandTotal} countUp className="block text-[40px] font-semibold leading-none tracking-[-0.035em]" />
            {worst && worst.diff >= 100 && (
              <p className="mt-3 text-sm leading-snug text-muted">
                An equal split would make <span className="font-semibold text-ink">{worst.name === "You" ? "you" : worst.name}</span> overpay <span className="font-semibold text-owe">{formatMoney(worst.diff)}</span>.
              </p>
            )}
            <Dashed />
            <ul className="-mx-2">
              {split.people.map((p, i) => {
                const isOpen = open === p.participantId;
                return (
                  <li key={p.participantId}>
                    <button onClick={() => setOpen(isOpen ? null : p.participantId)} aria-expanded={isOpen} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors duration-150 hover:bg-chip/60">
                      <Avatar name={p.name} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{p.name}</p>
                        <p className="truncate text-xs text-muted">{p.items.filter((x) => x.amount).map((x) => `${fractionLabel(x.fraction < 0.999 ? x.fraction : null)}${x.name}`).join(", ") || "nothing claimed"}</p>
                      </div>
                      <AnimatedMoney value={p.total} countUp delay={0.12 + i * 0.07} className="money shrink-0 text-base font-semibold" />
                      <motion.span animate={{ rotate: isOpen ? 180 : 0 }} className="shrink-0 text-muted">
                        <ChevronDown size={16} />
                      </motion.span>
                    </button>
                    <Collapse open={isOpen}>
                      <div className="flex flex-col gap-1.5 pb-3 pl-[60px] pr-8 pt-1 font-mono text-[13px]">
                        {p.items
                          .filter((x) => x.amount)
                          .map((x) => (
                            <Row key={x.itemId} l={`${fractionLabel(x.fraction < 0.999 ? x.fraction : null)}${x.name}`} r={x.amount} />
                          ))}
                        {p.discount > 0 && <Row l="Discount" r={-p.discount} />}
                        {p.charges
                          .filter((c) => c.amount)
                          .map((c) => (
                            <Row key={c.chargeId} l={c.label} r={c.amount} />
                          ))}
                        {p.tip > 0 && <Row l="Tip" r={p.tip} />}
                        {p.roundOff !== 0 && <Row l="Round off" r={p.roundOff} />}
                      </div>
                    </Collapse>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="receipt-edge" />
        </div>
        {split.unclaimedItemIds.length > 0 && <Notice tone="warn">Items nobody claimed are split equally between everyone.</Notice>}

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Settle up</SectionTitle>
          {transfers.length === 0 && <Card className="text-sm text-muted">Nobody owes anything.</Card>}
          {transfers.map((t) => (
            <PayCard key={`${t.from}-${t.to}`} from={nameOf(t.from)} to={nameOf(t.to)} upi={upiOf(t.to)} amount={t.amount} note={state.bill.restaurant || "Go Dutch"} />
          ))}
        </section>
      </StepBody>

      <ActionBar>
        {err && (
          <p role="alert" className="mb-2 text-sm text-owe">
            {err}
          </p>
        )}
        <div className="flex flex-col gap-2">
          {state.expenseId ? (
            <p className="flex h-11 items-center justify-center gap-2 text-sm font-medium text-owed">
              <Check size={16} /> Saved to your expenses
            </p>
          ) : signedIn ? (
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <Select value={groupId} aria-label="Save to group" onChange={(e) => setGroupId(e.target.value)} className="!h-11 text-[15px]">
                  <option value="">No group</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Button onClick={save} loading={saving}>
                Save split
              </Button>
            </div>
          ) : null}
          <a href={whatsappLink(summary)} target="_blank" rel="noreferrer" className={buttonClass(signedIn && !state.expenseId ? "secondary" : "primary", "md", "w-full")}>
            <WhatsAppGlyph /> Share on WhatsApp
          </a>
          {!signedIn && (
            <Link href={`/login?next=/split/${state.token}?step=result`} className="py-1 text-center text-sm font-medium text-brand-ink underline-offset-4 hover:underline">
              Sign in to save this to a group
            </Link>
          )}
        </div>
      </ActionBar>
    </>
  );
}

function WhatsAppGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="#25D366">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.1.1-1.8-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5.1-4.5-.1-.2-1.2-1.6-1.2-3.1s.8-2.2 1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.3 0 .5l-.3.5-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l2 .9c.3.1.5.2.5.3.1.2.1.7-.1 1.4Z" />
    </svg>
  );
}

function Row({ l, r }: { l: string; r: number }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="truncate text-muted">{l}</span>
      <span className="leader" />
      <span className="tabular">{formatMoney(r)}</span>
    </div>
  );
}

export function PayCard({ from, to, upi, amount, note, missingHint }: { from: string; to: string; upi: string | null; amount: number; note: string; missingHint?: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const link = upi ? upiLink({ pa: upi, pn: to, amount, note }) : null;
  const [isIOS, setIOS] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIOS(/iPhone|iPad|iPod/.test(navigator.userAgent));
  }, []);
  async function toggleQr() {
    if (!link) return;
    if (!qr) setQr(await QRCode.toDataURL(link, { margin: 1, width: 300 }));
    setShowQr((v) => !v);
  }
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="flex items-center">
          <Avatar name={from} size={30} className="ring-2 ring-card" />
          <Avatar name={to} size={30} className="-ml-2 ring-2 ring-card" />
        </span>
        <p className="min-w-0 flex-1 truncate text-sm">
          <span className="font-semibold">{from}</span> <span className="text-muted">{from === "You" ? "pay" : "pays"}</span> <span className="font-semibold">{to === "You" ? "you" : to}</span>
        </p>
        <span className="money shrink-0 text-lg font-semibold">{formatMoney(amount)}</span>
      </div>
      {link ? (
        <>
          <div className="flex gap-2">
            <a href={link} className={buttonClass("primary", "md", "flex-1")}>
              Pay {formatMoney(amount)} by UPI
            </a>
            <Button variant="secondary" aria-label={showQr ? "Hide QR code" : "Show QR code"} aria-expanded={showQr} onClick={toggleQr}>
              <QrCode size={18} />
            </Button>
          </div>
          {isIOS && (
            <div className="grid grid-cols-3 gap-2">
              {upiAppLinks(link).map((a) => (
                <a key={a.name} href={a.href} className={buttonClass("soft", "sm")}>
                  {a.name}
                </a>
              ))}
            </div>
          )}
          <button
            onClick={() =>
              navigator.clipboard
                ?.writeText(upi!)
                .then(() => toast("UPI ID copied"))
                .catch(() => toast("Couldn't copy", "warn"))
            }
            className="flex items-center gap-1.5 self-start rounded-md text-xs text-muted transition-colors hover:text-ink"
          >
            <Copy size={12} /> {upi}
          </button>
          <Collapse open={showQr && Boolean(qr)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr && <img src={qr} alt={`UPI QR code to pay ${to === "You" ? "you" : to}`} className="mx-auto mt-1 w-56 rounded-2xl bg-white p-3 shadow-card" />}
          </Collapse>
        </>
      ) : (
        <p className="text-sm text-muted">{missingHint ?? (to === "You" ? "Add your UPI ID in the People step to get a pay link." : `Add ${to}'s UPI ID in the People step to get a pay link.`)}</p>
      )}
    </Card>
  );
}
