"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, Info } from "lucide-react";
import type { BillState } from "@/lib/bill-state";
import { computeSplit } from "@/lib/split/engine";
import { simplifyDebts } from "@/lib/split/simplify";
import { formatMoney } from "@/lib/money";
import { useSpeechSupported, VOICE_UNSUPPORTED } from "@/lib/speech";
import { addVoiceNote, joinBill, toggleClaim } from "@/app/actions/bills";
import { Avatar, Button, Card, Input, List, SectionTitle, Skeleton } from "./ui";
import { AnimatedMoney } from "./motion";
import { Logo } from "./logo";
import { VoiceNote } from "./voice-note";
import { PayCard } from "./split-flow";

const fetcher = (u: string) => fetch(u).then((r) => r.json());

function Note({ children, tone }: { children: React.ReactNode; tone: "ok" | "warn" | "info" }) {
  const Icon = tone === "warn" ? AlertTriangle : tone === "ok" ? Check : Info;
  const cls = { ok: "bg-owed/10 text-owed", warn: "bg-brand-soft text-brand-ink", info: "bg-chip text-ink" }[tone];
  return (
    <div className={`flex gap-2.5 rounded-xl px-3.5 py-3 text-sm leading-snug ${cls}`}>
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

/** Public page for friends who scanned the QR: name → voice note / tap items → your pay link. No account needed. */
export function GuestJoin({ initial }: { initial: BillState }) {
  const { data, mutate } = useSWR<BillState>(`/api/bills/${initial.token}`, fetcher, { fallbackData: initial, refreshInterval: 2000 });
  const state = data && "token" in data ? data : initial;
  const [savedMe, setMe] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [upi, setUpi] = useState("");
  const [busy, setBusy] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const speech = useSpeechSupported();
  const key = `godutch:${initial.token}`;

  useEffect(() => {
    const saved = localStorage.getItem(key);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setMe(saved);
  }, [key]);

  // If the host removed this person, show the join form again instead of a broken page.
  const me = savedMe && state.participants.some((p) => p.id === savedMe) ? savedMe : null;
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
        const got = r.matched.map((m) => `${m.fraction != null && m.fraction < 0.999 ? `${Math.round(m.fraction * 100)}% of ` : ""}${m.name}`).join(", ");
        setMsg(r.unresolved.length ? { text: `${got ? `Got ${got}. ` : ""}Couldn't place “${r.unresolved.join("”, “")}”. Tap your items below.`, tone: "warn" } : got ? { text: `Got it: ${got}`, tone: "ok" } : { text: "Nothing on the bill matched. Try again, or tap your items.", tone: "warn" });
        if (navigator.vibrate) navigator.vibrate(30);
        mutate();
      } catch (e) {
        setMsg({ text: e instanceof Error ? e.message : "Couldn't save that.", tone: "warn" });
      } finally {
        setBusy(false);
      }
    },
    [me, state.token, mutate],
  );

  if (!me)
    return (
      <main className="flex flex-1 flex-col px-5 pb-10 pt-10">
        <div className="mx-auto flex w-full max-w-sm flex-col">
          <Logo size={40} />
          <p className="mt-6 font-mono text-xs font-medium uppercase tracking-[0.14em] text-muted">{state.bill.restaurant || "A shared bill"}</p>
          <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.03em]">Join the split</h1>
          <p className="mt-1.5 text-muted">Say what you had and get your exact share, taxes included. No account needed.</p>
          <div className="mt-6 flex items-center gap-3">
            <span className="flex -space-x-2">
              {state.participants.slice(0, 6).map((p) => (
                <Avatar key={p.id} name={p.name} size={32} className="ring-2 ring-bg" />
              ))}
            </span>
            <span className="text-sm text-muted">{state.participants.length} already here</span>
          </div>
          <form
            className="mt-8 flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              setBusy(true);
              setJoinErr(null);
              try {
                const r = await joinBill(state.token, name, upi);
                localStorage.setItem(key, r.participantId);
                setMe(r.participantId);
                mutate();
              } catch (err) {
                setJoinErr(err instanceof Error ? err.message : "Couldn't join. Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <Input label="Your name" value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="given-name" required />
            <Input label="Your UPI ID" hint="Optional. Only needed if someone pays you." value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@bank" autoCapitalize="none" />
            {joinErr && (
              <p role="alert" className="text-sm text-owe">
                {joinErr}
              </p>
            )}
            <Button size="lg" type="submit" disabled={!name.trim()} loading={busy} className="mt-2">
              Join the split
            </Button>
          </form>
        </div>
      </main>
    );

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center gap-3 px-4 pb-2 pt-5">
        <Logo size={28} />
        <div className="min-w-0">
          <p className="truncate font-mono text-xs font-medium uppercase tracking-[0.12em] text-muted">{state.bill.restaurant || "Bill"}</p>
          <p className="truncate font-semibold">You&apos;re in as {person(me)?.name}</p>
        </div>
      </header>
      <div className="flex flex-col gap-6 p-4 pb-40">
        {speech === true && (
          <Card className="flex flex-col items-center gap-3 px-4 pb-5 pt-5">
            <p className="text-sm text-muted">Say what you had</p>
            <VoiceNote onDone={onVoice} busy={busy} />
          </Card>
        )}
        {speech === null && <Skeleton className="h-60 rounded-2xl" />}
        {speech === false && <Note tone="info">{VOICE_UNSUPPORTED}</Note>}
        <AnimatePresence initial={false} mode="popLayout">
          {msg && (
            <motion.div key={msg.text} initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} aria-live="polite">
              <Note tone={msg.tone}>{msg.text}</Note>
            </motion.div>
          )}
        </AnimatePresence>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Tap what you had</SectionTitle>
          <List>
            {state.bill.items.map((it) => {
              const claimed = state.claims.some((c) => c.itemId === it.id && c.participantId === me);
              const others = state.claims.filter((c) => c.itemId === it.id && c.participantId !== me).length;
              return (
                <button
                  key={it.id}
                  aria-pressed={claimed}
                  onClick={async () => {
                    if (navigator.vibrate) navigator.vibrate(15);
                    const claims = claimed ? state.claims.filter((c) => !(c.participantId === me && c.itemId === it.id)) : [...state.claims, { participantId: me, itemId: it.id, fraction: null, by: me, src: "tap" as const }];
                    mutate({ ...state, claims }, { revalidate: false });
                    await toggleClaim(state.token, me, it.id);
                    mutate();
                  }}
                  className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors duration-200 ${claimed ? "bg-brand-soft" : "hover:bg-chip/60 active:bg-chip"}`}
                >
                  <span className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md border-[1.5px] transition-colors duration-200 ${claimed ? "border-brand bg-brand text-white" : "border-line bg-card"}`}>
                    <motion.span initial={false} animate={{ scale: claimed ? 1 : 0.3, opacity: claimed ? 1 : 0 }} transition={{ type: "spring", stiffness: 700, damping: 28 }} className="flex">
                      <Check size={14} strokeWidth={3.2} />
                    </motion.span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{it.name}</span>
                    {others > 0 && <span className="block text-xs text-muted">{others === 1 ? "1 other person" : `${others} others`} too</span>}
                  </span>
                  <span className="money shrink-0">{formatMoney(it.amount)}</span>
                </button>
              );
            })}
          </List>
        </section>

        {split.unclaimedItemIds.length > 0 && <Note tone="warn">Items nobody has claimed yet are shared by everyone for now, so your share will drop as others add theirs.</Note>}

        {myTransfers.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <SectionTitle>Pay your share</SectionTitle>
            {myTransfers.map((t) => {
              const payee = person(t.to);
              const to = !payee || payee.name === "You" ? "the bill payer" : payee.name;
              return <PayCard key={t.to} from="You" to={to} upi={payee?.upiId ?? null} amount={t.amount} note={state.bill.restaurant || "Go Dutch"} missingHint={`Ask ${to} for their UPI ID, or pay them in cash.`} />;
            })}
          </section>
        )}
      </div>

      {mine && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-(--col)">
          <div className="border-t border-line bg-bg/90 px-4 pt-3 backdrop-blur-xl" style={{ paddingBottom: "max(0.9rem, env(safe-area-inset-bottom))" }}>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-muted">Your share so far</p>
                <p className="text-xs text-muted/80">Includes your part of taxes, service and discounts</p>
              </div>
              <AnimatedMoney value={mine.total} className="shrink-0 text-[28px] font-semibold leading-none tracking-[-0.03em]" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
