"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import type { BillState } from "@/lib/bill-state";
import { computeSplit } from "@/lib/split/engine";
import { simplifyDebts } from "@/lib/split/simplify";
import { formatMoney } from "@/lib/money";
import { useSpeechSupported, VOICE_UNSUPPORTED } from "@/lib/speech";
import { addVoiceNote, joinBill, toggleClaim } from "@/app/actions/bills";
import { Button, Card, Input } from "./ui";
import { VoiceNote } from "./voice-note";
import { PayCard } from "./split-flow";

const fetcher = (u: string) => fetch(u).then((r) => r.json());

/** Public page for friends who scanned the QR: name → voice note / tap items → your pay link. No account needed. */
export function GuestJoin({ initial }: { initial: BillState }) {
  const { data, mutate } = useSWR<BillState>(`/api/bills/${initial.token}`, fetcher, { fallbackData: initial, refreshInterval: 2000 });
  const state = data && "token" in data ? data : initial;
  const [me, setMe] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [upi, setUpi] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const speech = useSpeechSupported();
  const key = `godutch:${initial.token}`;

  useEffect(() => {
    const saved = localStorage.getItem(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setMe(saved);
  }, [key]);

  const split = useMemo(() => computeSplit(state.bill, state.participants, state.claims, state.tip), [state]);
  const mine = split.people.find((p) => p.participantId === me);
  const payers = Object.keys(state.payers).length ? state.payers : { [state.participants[0].id]: split.grandTotal };
  const net: Record<string, number> = {};
  for (const p of split.people) net[p.participantId] = (payers[p.participantId] ?? 0) - p.total;
  const myTransfers = simplifyDebts(net).filter((t) => t.from === me);
  const person = (id: string) => state.participants.find((p) => p.id === id);

  const onVoice = useCallback(
    async (text: string) => {
      if (!me) return;
      setBusy(true);
      try {
        const r = await addVoiceNote(state.token, me, text);
        setMsg(r.unresolved.length ? `Couldn't place “${r.unresolved.join("”, “")}”. Tap your items below.` : `Got it: ${r.matched.map((m) => `${m.fraction != null && m.fraction < 0.999 ? `${Math.round(m.fraction * 100)}% of ` : ""}${m.name}`).join(", ") || "nothing matched"}`);
        mutate();
      } finally {
        setBusy(false);
      }
    },
    [me, state.token, mutate],
  );

  if (!me)
    return (
      <div className="flex flex-1 flex-col gap-4 p-5">
        <p className="mt-6 text-sm font-semibold text-brand">Go Dutch</p>
        <h1 className="text-2xl font-extrabold">Join the split for {state.bill.restaurant || "this bill"}</h1>
        <p className="text-muted">Say what you had and get your exact share, taxes included.</p>
        <Input label="Your name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <Input label="Your UPI ID (optional)" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@bank" />
        <Button
          size="lg"
          disabled={!name.trim() || busy}
          onClick={async () => {
            setBusy(true);
            const r = await joinBill(state.token, name, upi);
            localStorage.setItem(key, r.participantId);
            setMe(r.participantId);
            setBusy(false);
            mutate();
          }}
        >
          Join
        </Button>
      </div>
    );

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pb-12">
      <h1 className="mt-2 text-xl font-extrabold">{state.bill.restaurant || "Bill"}, as {person(me)?.name}</h1>
      {speech === true && (
        <Card><VoiceNote onDone={onVoice} busy={busy} /></Card>
      )}
      {speech === false && <p className="rounded-2xl bg-chip p-3 text-sm">{VOICE_UNSUPPORTED}</p>}
      {msg && <p className="pop rounded-2xl bg-brand-soft p-3 text-sm text-brand-ink">{msg}</p>}
      <h2 className="px-1 text-sm font-bold uppercase tracking-wide text-muted">Tap what you had</h2>
      {state.bill.items.map((it) => {
        const claimed = state.claims.some((c) => c.itemId === it.id && c.participantId === me);
        return (
          <button key={it.id} onClick={async () => {
            const claims = claimed ? state.claims.filter((c) => !(c.participantId === me && c.itemId === it.id)) : [...state.claims, { participantId: me, itemId: it.id, fraction: null, by: me }];
            mutate({ ...state, claims }, { revalidate: false });
            await toggleClaim(state.token, me, it.id);
            mutate();
          }} className={`flex items-center justify-between rounded-3xl border p-3 text-left ${claimed ? "border-brand bg-brand-soft" : "border-line bg-card"}`}>
            <span className="font-semibold">{it.name}</span>
            <span className="tabular">{formatMoney(it.amount)}</span>
          </button>
        );
      })}
      {mine && (
        <Card className="bg-deep text-white !border-deep">
          <p className="text-sm text-white/70">Your share so far</p>
          <p className="text-3xl font-extrabold tabular">{formatMoney(mine.total)}</p>
          <p className="text-xs text-white/70">Includes your part of taxes, service charge and discounts. Updates as others add their notes.</p>
        </Card>
      )}
      {split.unclaimedItemIds.length > 0 && (
        <p className="rounded-2xl bg-brand-soft p-3 text-sm text-brand-ink">Items nobody has claimed yet are shared by everyone for now, so your share will drop as others add theirs.</p>
      )}
      {myTransfers.map((t) => {
        const payee = person(t.to);
        const name = !payee || payee.name === "You" ? "the bill payer" : payee.name;
        return (
          <PayCard key={t.to} from="You" to={name} upi={payee?.upiId ?? null} amount={t.amount} note={state.bill.restaurant || "Go Dutch"} missingHint={`Ask ${name} for their UPI ID, or pay them in cash.`} />
        );
      })}
    </div>
  );
}
