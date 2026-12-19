"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { AlertTriangle, Check, ChevronDown, Copy, Plus, QrCode, Share2, Trash2, Users, X } from "lucide-react";
import type { BillParticipant, BillState } from "@/lib/bill-state";
import type { Bill, BillCharge, BillItem, ItemCategory, Scope } from "@/lib/split/types";
import { billTotal, computeSplit, equalSplit, reconciles } from "@/lib/split/engine";
import { simplifyDebts } from "@/lib/split/simplify";
import { formatMoney, fromPaise, toPaise } from "@/lib/money";
import { upiAppLinks, upiLink, whatsappLink } from "@/lib/upi";
import { useSpeechSupported, VOICE_UNSUPPORTED } from "@/lib/speech";
import { addVoiceNote, finalizeBill, saveBill, shareUnclaimed, toggleClaim } from "@/app/actions/bills";
import { Avatar, Button, Card, Input } from "./ui";
import { VoiceNote } from "./voice-note";

const fetcher = (u: string) => fetch(u).then((r) => r.json());
const STEPS = ["items", "people", "claims", "result"] as const;
type Step = (typeof STEPS)[number];
const STEP_LABEL: Record<Step, string> = { items: "Items", people: "People", claims: "Who had what", result: "Pay" };

export function SplitFlow({
  initial,
  initialStep,
  note,
  signedIn,
  groups,
}: {
  initial: BillState;
  initialStep: Step;
  note?: string | null;
  signedIn: boolean;
  groups: { id: string; name: string }[];
}) {
  const token = initial.token;
  const { data, mutate } = useSWR<BillState>(`/api/bills/${token}`, fetcher, { fallbackData: initial, refreshInterval: 2000 });
  const state = data && "token" in data ? data : initial;
  const [step, setStep] = useState<Step>(initial.status === "final" ? "result" : initialStep);

  return (
    <div className="flex flex-1 flex-col">
      <nav className="sticky top-14 z-10 flex gap-1 border-b border-line bg-bg/95 px-3 py-2 backdrop-blur">
        {STEPS.map((s, i) => (
          <button
            key={s}
            onClick={() => setStep(s)}
            className={`flex-1 rounded-xl py-2 text-xs font-bold ${step === s ? "bg-brand text-white" : "text-muted"}`}
          >
            {i + 1}. {STEP_LABEL[s]}
          </button>
        ))}
      </nav>
      {note && step === "items" && <p className="mx-4 mt-3 rounded-2xl bg-brand-soft p-3 text-sm text-brand-ink">{note}</p>}
      {step === "items" && <ItemsStep state={state} onSaved={(s) => { mutate(s, false); setStep("people"); }} />}
      {step === "people" && <PeopleStep state={state} onSaved={(s) => { mutate(s, false); setStep("claims"); }} />}
      {step === "claims" && <ClaimsStep state={state} refresh={() => mutate()} setLocal={(s) => mutate(s, { revalidate: false })} onNext={() => setStep("result")} />}
      {step === "result" && <ResultStep state={state} signedIn={signedIn} groups={groups} />}
    </div>
  );
}

/* ---------------- Step 1: items ---------------- */

const CATS: ItemCategory[] = ["food", "beverage", "liquor", "other"];
const SCOPES: { v: Scope; l: string }[] = [
  { v: "all", l: "Everything" },
  { v: "food", l: "Food" },
  { v: "nonliquor", l: "All but liquor" },
  { v: "liquor", l: "Liquor" },
  { v: "beverage", l: "Drinks" },
];

function rupees(p: number) {
  return p ? fromPaise(p).toString() : "";
}

function ItemsStep({ state, onSaved }: { state: BillState; onSaved: (s: BillState) => void }) {
  const [bill, setBill] = useState<Bill>(state.bill);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const total = billTotal(bill);
  const ok = reconciles(bill);
  const diff = bill.printedTotal != null ? total - bill.printedTotal : null;

  const setItem = (i: number, p: Partial<BillItem>) => setBill((b) => ({ ...b, items: b.items.map((it, k) => (k === i ? { ...it, ...p } : it)) }));
  const setCharge = (i: number, p: Partial<BillCharge>) => setBill((b) => ({ ...b, charges: b.charges.map((c, k) => (k === i ? { ...c, ...p } : c)) }));
  const nextId = (prefix: string, list: { id: string }[]) => `${prefix}${Math.max(0, ...list.map((x) => parseInt(x.id.slice(1)) || 0)) + 1}`;

  async function save() {
    setSaving(true);
    setErr(null);
    try {
      const clean: Bill = { ...bill, items: bill.items.filter((i) => i.name.trim() && i.amount > 0) };
      if (!clean.items.length) throw new Error("Add at least one item.");
      if (clean.printedTotal == null || clean.printedTotal <= 0) clean.printedTotal = billTotal(clean);
      onSaved(await saveBill(state.token, { bill: clean }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 p-4 pb-28">
      <Card className="!p-3">
        <input
          value={bill.restaurant ?? ""}
          onChange={(e) => setBill({ ...bill, restaurant: e.target.value })}
          placeholder="Restaurant name"
          className="w-full bg-transparent px-1 text-lg font-bold outline-none placeholder:text-muted"
        />
        <p className="px-1 text-xs text-muted">
          {state.ocrSource === "device" && "Read on your phone · free"}
          {state.ocrSource === "ai" && "Read by Claude Haiku 5.5"}
          {state.ocrSource === "cache" && "Same photo as before · free"}
          {state.ocrSource === "sample" && "Sample bill · free"}
          {state.ocrSource === "mock" && "Test mode sample · free"}
          {state.ocrSource === "manual" && "Typed in by hand"}
        </p>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Items</h2>
        {bill.items.map((it, i) => (
          <Card key={it.id} className="flex flex-col gap-2 !p-3">
            <div className="flex items-center gap-2">
              <input value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder="Item" className="min-w-0 flex-1 bg-transparent font-semibold outline-none" />
              <button aria-label="Remove item" onClick={() => setBill({ ...bill, items: bill.items.filter((_, k) => k !== i) })} className="text-muted">
                <X size={18} />
              </button>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <label className="flex items-center gap-1 text-muted">
                Qty
                <input type="number" inputMode="numeric" min={1} value={it.qty} onChange={(e) => setItem(i, { qty: Math.max(1, parseInt(e.target.value) || 1) })} className="w-12 rounded-lg border border-line bg-bg px-2 py-1 text-ink" />
              </label>
              <select value={it.category} onChange={(e) => setItem(i, { category: e.target.value as ItemCategory })} className="rounded-lg border border-line bg-bg px-2 py-1 text-ink">
                {CATS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <label className="ml-auto flex items-center gap-1 font-semibold">
                ₹
                <input type="number" inputMode="decimal" step="0.01" defaultValue={rupees(it.amount)} onChange={(e) => setItem(i, { amount: toPaise(e.target.value) })} className="w-24 rounded-lg border border-line bg-bg px-2 py-1 text-right tabular" />
              </label>
            </div>
          </Card>
        ))}
        <Button variant="secondary" onClick={() => setBill({ ...bill, items: [...bill.items, { id: nextId("i", bill.items), name: "", qty: 1, amount: 0, category: "food" }] })}>
          <Plus size={18} /> Add item
        </Button>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Taxes, charges and discounts</h2>
        {bill.charges.map((c, i) => (
          <Card key={c.id} className="flex flex-wrap items-center gap-2 !p-3 text-sm">
            <input value={c.label} onChange={(e) => setCharge(i, { label: e.target.value })} className="min-w-0 flex-1 bg-transparent font-semibold outline-none" />
            <select value={c.appliesTo} onChange={(e) => setCharge(i, { appliesTo: e.target.value as Scope })} className="rounded-lg border border-line bg-bg px-2 py-1">
              {SCOPES.map((s) => (<option key={s.v} value={s.v}>on {s.l.toLowerCase()}</option>))}
            </select>
            <label className="flex items-center gap-1 font-semibold">
              ₹<input type="number" inputMode="decimal" step="0.01" defaultValue={rupees(c.amount)} onChange={(e) => setCharge(i, { amount: toPaise(e.target.value) })} className="w-20 rounded-lg border border-line bg-bg px-2 py-1 text-right tabular" />
            </label>
            <button aria-label="Remove" onClick={() => setBill({ ...bill, charges: bill.charges.filter((_, k) => k !== i) })} className="text-muted"><X size={16} /></button>
          </Card>
        ))}
        {bill.discounts.map((d, i) => (
          <Card key={d.id} className="flex flex-wrap items-center gap-2 !p-3 text-sm">
            <input value={d.label} onChange={(e) => setBill({ ...bill, discounts: bill.discounts.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} className="min-w-0 flex-1 bg-transparent font-semibold text-owed outline-none" />
            <select value={d.appliesTo} onChange={(e) => setBill({ ...bill, discounts: bill.discounts.map((x, k) => (k === i ? { ...x, appliesTo: e.target.value as Scope } : x)) })} className="rounded-lg border border-line bg-bg px-2 py-1">
              {SCOPES.map((s) => (<option key={s.v} value={s.v}>on {s.l.toLowerCase()}</option>))}
            </select>
            <label className="flex items-center gap-1 font-semibold text-owed">
              −₹<input type="number" inputMode="decimal" step="0.01" defaultValue={rupees(d.amount)} onChange={(e) => setBill({ ...bill, discounts: bill.discounts.map((x, k) => (k === i ? { ...x, amount: toPaise(e.target.value) } : x)) })} className="w-20 rounded-lg border border-line bg-bg px-2 py-1 text-right tabular text-ink" />
            </label>
            <button aria-label="Remove" onClick={() => setBill({ ...bill, discounts: bill.discounts.filter((_, k) => k !== i) })} className="text-muted"><X size={16} /></button>
          </Card>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={() => setBill({ ...bill, charges: [...bill.charges, { id: nextId("c", bill.charges), kind: "other", label: "Tax / charge", amount: 0, appliesTo: "all" }] })}>
            <Plus size={16} /> Tax or charge
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setBill({ ...bill, discounts: [...bill.discounts, { id: nextId("d", bill.discounts), label: "Discount", amount: 0, appliesTo: "all" }] })}>
            <Plus size={16} /> Discount
          </Button>
        </div>
        <Card className="flex items-center justify-between !p-3 text-sm">
          <span className="font-semibold">Round off</span>
          <label className="flex items-center gap-1 font-semibold">
            ₹<input type="number" inputMode="decimal" step="0.01" defaultValue={bill.roundOff ? fromPaise(bill.roundOff) : ""} onChange={(e) => setBill({ ...bill, roundOff: toPaise(e.target.value) })} className="w-20 rounded-lg border border-line bg-bg px-2 py-1 text-right tabular" />
          </label>
        </Card>
        <Card className="flex items-center justify-between !p-3 text-sm">
          <span className="font-semibold">Printed total</span>
          <label className="flex items-center gap-1 font-semibold">
            ₹<input type="number" inputMode="decimal" step="0.01" defaultValue={bill.printedTotal ? fromPaise(bill.printedTotal) : ""} onChange={(e) => setBill({ ...bill, printedTotal: e.target.value ? toPaise(e.target.value) : null })} className="w-24 rounded-lg border border-line bg-bg px-2 py-1 text-right tabular" />
          </label>
        </Card>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[480px] border-t border-line bg-bg/95 p-3 backdrop-blur safe-bottom">
        <div className="mb-2 flex items-center justify-between px-1 text-sm">
          {bill.printedTotal ? (
            ok ? (
              <span className="flex items-center gap-1 font-semibold text-owed"><Check size={16} /> Adds up to the printed total</span>
            ) : (
              <span className="flex items-center gap-1 font-semibold text-brand-ink"><AlertTriangle size={16} /> Off by {formatMoney(Math.abs(diff ?? 0))}</span>
            )
          ) : (
            <span className="text-muted">Add the printed total to check the bill</span>
          )}
          <span className="font-bold tabular">{formatMoney(total)}</span>
        </div>
        {err && <p className="mb-2 text-sm text-owe">{err}</p>}
        <Button className="w-full" size="lg" onClick={save} disabled={saving}>{saving ? "Saving…" : "Next: who's eating"}</Button>
      </div>
    </div>
  );
}

/* ---------------- Step 2: people, payers, tip ---------------- */

function PeopleStep({ state, onSaved }: { state: BillState; onSaved: (s: BillState) => void }) {
  const [people, setPeople] = useState<BillParticipant[]>(state.participants);
  const [name, setName] = useState("");
  const [multi, setMulti] = useState(Object.keys(state.payers).length > 1);
  const [payer, setPayer] = useState<string>(Object.keys(state.payers)[0] ?? state.participants[0]?.id);
  const [payers, setPayers] = useState<Record<string, number>>(state.payers);
  const [tip, setTip] = useState(state.tip);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const total = billTotal(state.bill) + tip.amount;

  function add() {
    const n = name.trim();
    if (!n) return;
    setPeople([...people, { id: `p_${Math.random().toString(36).slice(2, 10)}`, name: n, upiId: null }]);
    setName("");
  }

  async function save() {
    setErr(null);
    let p: Record<string, number>;
    if (multi) {
      p = Object.fromEntries(Object.entries(payers).filter(([id, v]) => v > 0 && people.some((x) => x.id === id)));
      const sum = Object.values(p).reduce((a, b) => a + b, 0);
      if (sum !== total) return setErr(`Payments add up to ${formatMoney(sum)}, but the bill is ${formatMoney(total)}.`);
    } else {
      p = { [payer ?? people[0].id]: total };
    }
    if (people.length < 2) return setErr("Add at least one more person.");
    setSaving(true);
    try {
      onSaved(await saveBill(state.token, { participants: people, payers: p, tip }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 p-4 pb-28">
      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Who&apos;s splitting</h2>
        {people.map((p, i) => (
          <Card key={p.id} className="flex items-center gap-3 !p-3">
            <Avatar name={p.name} size={36} />
            <div className="min-w-0 flex-1">
              <input value={p.name} onChange={(e) => setPeople(people.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))} className="w-full bg-transparent font-semibold outline-none" />
              <input value={p.upiId ?? ""} onChange={(e) => setPeople(people.map((x) => (x.id === p.id ? { ...x, upiId: e.target.value } : x)))} placeholder="UPI ID (to receive money)" className="w-full bg-transparent text-sm text-muted outline-none placeholder:text-muted/70" />
            </div>
            {i > 0 && (
              <button aria-label={`Remove ${p.name}`} onClick={() => setPeople(people.filter((x) => x.id !== p.id))} className="text-muted"><Trash2 size={18} /></button>
            )}
          </Card>
        ))}
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add a name" />
          <Button onClick={add} aria-label="Add person"><Plus size={20} /></Button>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Who paid the bill</h2>
        <div className="flex rounded-2xl bg-chip p-1 text-sm font-semibold">
          <button onClick={() => setMulti(false)} className={`flex-1 rounded-xl py-2 ${!multi ? "bg-card shadow-sm" : "text-muted"}`}>One person</button>
          <button onClick={() => setMulti(true)} className={`flex-1 rounded-xl py-2 ${multi ? "bg-card shadow-sm" : "text-muted"}`}>Several people</button>
        </div>
        {!multi ? (
          <div className="flex flex-wrap gap-2">
            {people.map((p) => (
              <button key={p.id} onClick={() => setPayer(p.id)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${payer === p.id ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-card"}`}>
                {p.name}
              </button>
            ))}
          </div>
        ) : (
          people.map((p) => (
            <Card key={p.id} className="flex items-center justify-between !p-3 text-sm">
              <span className="font-semibold">{p.name} paid</span>
              <label className="flex items-center gap-1 font-semibold">
                ₹<input type="number" inputMode="decimal" step="0.01" defaultValue={payers[p.id] ? fromPaise(payers[p.id]) : ""} onChange={(e) => setPayers({ ...payers, [p.id]: toPaise(e.target.value) })} className="w-24 rounded-lg border border-line bg-bg px-2 py-1 text-right tabular" />
              </label>
            </Card>
          ))
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Tip (optional)</h2>
        <Card className="flex flex-wrap items-center gap-2 !p-3 text-sm">
          <label className="flex items-center gap-1 font-semibold">
            ₹<input type="number" inputMode="decimal" step="0.01" defaultValue={tip.amount ? fromPaise(tip.amount) : ""} onChange={(e) => setTip({ ...tip, amount: toPaise(e.target.value) })} className="w-24 rounded-lg border border-line bg-bg px-2 py-1 text-right tabular" />
          </label>
          <div className="ml-auto flex rounded-xl bg-chip p-1 font-semibold">
            <button onClick={() => setTip({ ...tip, mode: "equal" })} className={`rounded-lg px-3 py-1 ${tip.mode === "equal" ? "bg-card shadow-sm" : "text-muted"}`}>Equally</button>
            <button onClick={() => setTip({ ...tip, mode: "proportional" })} className={`rounded-lg px-3 py-1 ${tip.mode === "proportional" ? "bg-card shadow-sm" : "text-muted"}`}>By what they ate</button>
          </div>
        </Card>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[480px] border-t border-line bg-bg/95 p-3 backdrop-blur safe-bottom">
        {err && <p className="mb-2 text-sm text-owe">{err}</p>}
        <Button className="w-full" size="lg" onClick={save} disabled={saving}>{saving ? "Saving…" : "Next: who had what"}</Button>
      </div>
    </div>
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
  const [feedback, setFeedback] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const joinUrl = typeof window !== "undefined" ? `${window.location.origin}/s/${state.token}` : "";
  const activePerson = state.participants.find((p) => p.id === active) ?? state.participants[0];
  const split = useMemo(() => computeSplit(state.bill, state.participants, state.claims, state.tip), [state]);
  const unclaimed = state.bill.items.filter((i) => !state.claims.some((c) => c.itemId === i.id));

  const onVoice = useCallback(
    async (text: string) => {
      if (!activePerson) return;
      setBusy(true);
      setFeedback(null);
      try {
        const r = await addVoiceNote(state.token, activePerson.id, text);
        const names = r.matched.map((m) => `${fractionLabel(m.fraction)}${m.name}`).join(", ");
        if (r.unresolved.length)
          setFeedback({ text: `${names ? `Got: ${names}. ` : ""}Couldn't place “${r.unresolved.join("”, “")}”. Tap the items below instead.${r.aiNote ? ` ${r.aiNote}` : ""}`, tone: "warn" });
        else setFeedback({ text: `Got it: ${names || "nothing matched"}${r.usedAI ? " (with a little AI help)" : ""}`, tone: names ? "ok" : "warn" });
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

  async function showQr() {
    setQr(await QRCode.toDataURL(joinUrl, { margin: 1, width: 320 }));
  }

  return (
    <div className="flex flex-col gap-4 p-4 pb-28">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {state.participants.map((p) => (
          <button key={p.id} onClick={() => setActive(p.id)} className={`flex shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-semibold ${active === p.id ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-card"}`}>
            <Avatar name={p.name} size={28} /> {p.name}
            {state.transcripts[p.id] && <Check size={14} className="text-owed" />}
          </button>
        ))}
      </div>

      {speech === true && (
        <Card className="flex flex-col gap-2">
          <p className="text-center text-sm text-muted">
            Pass the phone to <b className="text-ink">{activePerson?.name}</b>
          </p>
          <VoiceNote key={activePerson?.id} onDone={onVoice} busy={busy} />
          {state.transcripts[activePerson?.id ?? ""] && !busy && <p className="text-center text-xs text-muted">Last note: “{state.transcripts[activePerson!.id]}”</p>}
        </Card>
      )}
      {speech === false && <p className="rounded-2xl bg-chip p-3 text-sm">{VOICE_UNSUPPORTED}</p>}
      {feedback && <p className={`pop rounded-2xl p-3 text-sm ${feedback.tone === "ok" ? "bg-owed/10 text-owed" : "bg-brand-soft text-brand-ink"}`}>{feedback.text}</p>}

      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Tap what {activePerson?.name} had</h2>
        <button onClick={showQr} className="flex items-center gap-1 text-sm font-semibold text-teal"><QrCode size={16} /> Join on own phone</button>
      </div>
      {state.bill.items.map((it) => {
        const cs = state.claims.filter((c) => c.itemId === it.id);
        const mine = cs.some((c) => c.participantId === active);
        return (
          <button
            key={it.id}
            onClick={async () => {
              if (navigator.vibrate) navigator.vibrate(15);
              const who = active!;
              const claims = mine
                ? state.claims.filter((c) => !(c.participantId === who && c.itemId === it.id))
                : [...state.claims, { participantId: who, itemId: it.id, fraction: null, by: who }];
              setLocal({ ...state, claims }); // instant feedback; the server copy follows
              await toggleClaim(state.token, who, it.id);
              refresh();
            }}
            className={`flex items-center gap-3 rounded-3xl border p-3 text-left transition-colors ${mine ? "border-brand bg-brand-soft" : "border-line bg-card"}`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{it.name}{it.qty > 1 ? ` ×${it.qty}` : ""}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {cs.length === 0 && <span className="text-xs text-muted">nobody yet</span>}
                {cs.map((c, k) => {
                  const p = state.participants.find((x) => x.id === c.participantId);
                  return p ? <span key={k} className="rounded-full bg-chip px-2 py-0.5 text-xs font-semibold">{fractionLabel(c.fraction)}{p.name}</span> : null;
                })}
              </div>
            </div>
            <span className="font-semibold tabular">{formatMoney(it.amount)}</span>
          </button>
        );
      })}

      {qr && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-6" onClick={() => setQr(null)}>
          <div className="pop flex w-full max-w-xs flex-col items-center gap-3 rounded-3xl bg-card p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <p className="font-bold">Scan to join this split</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR code to join this split" className="w-full rounded-xl bg-white p-2" />
            <p className="text-sm text-muted">Friends add their name and voice note on their own phone. No account needed.</p>
            <Button variant="secondary" size="sm" onClick={() => navigator.clipboard?.writeText(joinUrl)}><Copy size={14} /> Copy link</Button>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[480px] border-t border-line bg-bg/95 p-3 backdrop-blur safe-bottom">
        {unclaimed.length > 0 && (
          <div className="mb-2 flex items-center justify-between gap-2 text-sm">
            <span className="text-brand-ink">{unclaimed.length} item{unclaimed.length > 1 ? "s" : ""} not claimed</span>
            <button onClick={async () => { await shareUnclaimed(state.token); refresh(); }} className="font-semibold text-teal">Split among everyone</button>
          </div>
        )}
        {split.overclaimedItemIds.length > 0 && <p className="mb-2 text-sm text-brand-ink">Some items are claimed more than once; shares are scaled to fit.</p>}
        <Button className="w-full" size="lg" onClick={onNext}>See the split</Button>
      </div>
    </div>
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
  const worst = split.people
    .map((p, j) => ({ name: p.name, diff: eq[j] - p.total }))
    .sort((a, b) => b.diff - a.diff)[0];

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
      router.push(r.groupId ? `/groups/${r.groupId}` : `/activity`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 p-4 pb-40">
      <Card className="bg-deep text-white !border-deep">
        <p className="text-sm text-white/70">{state.bill.restaurant || "Bill"} · total</p>
        <p className="text-3xl font-extrabold tabular">{formatMoney(split.grandTotal)}</p>
        {worst && worst.diff >= 100 && (
          <p className="mt-1 text-sm text-white/80">
            An equal split would make {worst.name} overpay {formatMoney(worst.diff)}.
          </p>
        )}
      </Card>
      {split.unclaimedItemIds.length > 0 && (
        <p className="rounded-2xl bg-brand-soft p-3 text-sm text-brand-ink">Unclaimed items are split equally between everyone.</p>
      )}

      {split.people.map((p) => (
        <Card key={p.participantId} className="!p-0">
          <button onClick={() => setOpen(open === p.participantId ? null : p.participantId)} className="flex w-full items-center gap-3 p-4 text-left">
            <Avatar name={p.name} size={40} />
            <div className="flex-1">
              <p className="font-bold">{p.name}</p>
              <p className="text-xs text-muted">{p.items.filter((i) => i.amount).map((i) => `${fractionLabel(i.fraction < 0.999 ? i.fraction : null)}${i.name}`).join(", ") || "nothing claimed"}</p>
            </div>
            <span className="text-lg font-extrabold tabular">{formatMoney(p.total)}</span>
            <ChevronDown size={18} className={`text-muted transition-transform ${open === p.participantId ? "rotate-180" : ""}`} />
          </button>
          {open === p.participantId && (
            <div className="flex flex-col gap-1 border-t border-line px-4 py-3 text-sm">
              {p.items.filter((i) => i.amount).map((i) => (
                <Row key={i.itemId} l={`${fractionLabel(i.fraction < 0.999 ? i.fraction : null)}${i.name}`} r={i.amount} />
              ))}
              {p.discount > 0 && <Row l="Discount" r={-p.discount} />}
              {p.charges.filter((c) => c.amount).map((c) => <Row key={c.chargeId} l={c.label} r={c.amount} />)}
              {p.tip > 0 && <Row l="Tip" r={p.tip} />}
              {p.roundOff !== 0 && <Row l="Round off" r={p.roundOff} />}
            </div>
          )}
        </Card>
      ))}

      <h2 className="mt-2 px-1 text-sm font-bold uppercase tracking-wide text-muted">Pay up</h2>
      {transfers.length === 0 && <p className="px-1 text-sm text-muted">Nobody owes anything.</p>}
      {transfers.map((t) => <PayCard key={`${t.from}-${t.to}`} from={nameOf(t.from)} to={nameOf(t.to)} upi={upiOf(t.to)} amount={t.amount} note={state.bill.restaurant || "Go Dutch"} />)}

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex w-full max-w-[480px] flex-col gap-2 border-t border-line bg-bg/95 p-3 backdrop-blur safe-bottom">
        {err && <p className="text-sm text-owe">{err}</p>}
        <a href={whatsappLink(summary)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#25D366] font-semibold text-white">
          <Share2 size={18} /> Share on WhatsApp
        </a>
        {state.expenseId ? (
          <p className="text-center text-sm font-semibold text-owed">Saved to your expenses ✓</p>
        ) : signedIn ? (
          <div className="flex gap-2">
            <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className="h-11 min-w-0 flex-1 rounded-2xl border border-line bg-card px-3 text-sm font-semibold">
              <option value="">No group</option>
              {groups.map((g) => (<option key={g.id} value={g.id}>{g.name}</option>))}
            </select>
            <Button onClick={save} disabled={saving}><Users size={16} /> {saving ? "Saving…" : "Save"}</Button>
          </div>
        ) : (
          <Link href={`/login?next=/split/${state.token}?step=result`} className="text-center text-sm font-semibold text-teal">Sign in to save this to a group</Link>
        )}
      </div>
    </div>
  );
}

function Row({ l, r }: { l: string; r: number }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{l}</span>
      <span className="tabular">{formatMoney(r)}</span>
    </div>
  );
}

export function PayCard({ from, to, upi, amount, note, missingHint }: { from: string; to: string; upi: string | null; amount: number; note: string; missingHint?: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const link = upi ? upiLink({ pa: upi, pn: to, amount, note }) : null;
  const [isIOS, setIOS] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIOS(/iPhone|iPad|iPod/.test(navigator.userAgent));
  }, []);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="font-semibold">{from}</span>
        <span className="text-muted">→</span>
        <span className="font-semibold">{to}</span>
        <span className="ml-auto text-lg font-extrabold tabular">{formatMoney(amount)}</span>
      </div>
      {link ? (
        <>
          <div className="flex gap-2">
            <a href={link} className="inline-flex h-11 flex-1 items-center justify-center rounded-2xl bg-brand font-semibold text-white">Pay {formatMoney(amount)} via UPI</a>
            <Button variant="secondary" aria-label="Show QR" onClick={async () => setQr(qr ? null : await QRCode.toDataURL(link, { margin: 1, width: 280 }))}><QrCode size={18} /></Button>
          </div>
          {isIOS && (
            <div className="flex gap-2 text-sm">
              {upiAppLinks(link).map((a) => (<a key={a.name} href={a.href} className="flex-1 rounded-xl border border-line py-2 text-center font-semibold">{a.name}</a>))}
            </div>
          )}
          <button onClick={() => navigator.clipboard?.writeText(upi!)} className="flex items-center gap-1 self-start text-xs text-muted"><Copy size={12} /> {upi}</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img src={qr} alt={`UPI QR code to pay ${to}`} className="mx-auto w-56 rounded-xl bg-white p-2" />}
        </>
      ) : (
        <p className="text-sm text-muted">{missingHint ?? `Add ${to}'s UPI ID in step 2 to get a pay link.`}</p>
      )}
    </Card>
  );
}
