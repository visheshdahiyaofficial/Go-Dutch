"use client";
import { useEffect, useState, useTransition } from "react";
import QRCode from "qrcode";
import { Copy, HandCoins, Plus, UserPlus, X } from "lucide-react";
import { addExpense, addMember, recordSettlement, type SplitMode } from "@/app/actions/groups";
import { formatMoney, toPaise } from "@/lib/money";
import { upiLink, whatsappLink } from "@/lib/upi";
import { Button, Input } from "./ui";

type M = { id: string; name: string; upiId: string | null };
type T = { from: string; to: string; amount: number };

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div className="pop max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-bg p-4 pb-8 safe-bottom" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-chip"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function GroupActions({ groupId, meId, members, transfers, invitePath, groupName }: { groupId: string; meId: string; members: M[]; transfers: T[]; invitePath: string; groupName: string }) {
  const [open, setOpen] = useState<null | "menu" | "expense" | "settle" | "invite">(null);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen("menu")}><Plus size={18} /> More</Button>
      {open === "menu" && (
        <Sheet title={groupName} onClose={() => setOpen(null)}>
          <div className="flex flex-col gap-2">
            <Button variant="secondary" size="lg" onClick={() => setOpen("expense")}><Plus size={18} /> Add an expense</Button>
            <Button variant="secondary" size="lg" onClick={() => setOpen("settle")}><HandCoins size={18} /> Settle up</Button>
            <Button variant="secondary" size="lg" onClick={() => setOpen("invite")}><UserPlus size={18} /> Add or invite people</Button>
          </div>
        </Sheet>
      )}
      {open === "expense" && <Sheet title="Add an expense" onClose={() => setOpen(null)}><ExpenseForm groupId={groupId} meId={meId} members={members} done={() => setOpen(null)} /></Sheet>}
      {open === "settle" && <Sheet title="Settle up" onClose={() => setOpen(null)}><SettleForm groupId={groupId} meId={meId} members={members} transfers={transfers} done={() => setOpen(null)} /></Sheet>}
      {open === "invite" && <Sheet title="Add people" onClose={() => setOpen(null)}><InviteForm groupId={groupId} invitePath={invitePath} groupName={groupName} /></Sheet>}
    </>
  );
}

function ExpenseForm({ groupId, meId, members, done }: { groupId: string; meId: string; members: M[]; done: () => void }) {
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState(meId);
  const [mode, setMode] = useState<SplitMode>("equal");
  const [incl, setIncl] = useState<string[]>(members.map((m) => m.id));
  const [values, setValues] = useState<Record<string, string>>({});
  const [repeat, setRepeat] = useState<"none" | "weekly" | "monthly">("none");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const total = toPaise(amount || "0");
  const hint = mode === "exact" ? "₹" : mode === "percent" ? "%" : mode === "shares" ? "shares" : "";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addExpense({ groupId, description: desc, amount, paidBy, mode, members: incl, values, repeat });
          if (r.error) setErr(r.error);
          else done();
        });
      }}
      className="flex flex-col gap-3"
    >
      <Input label="What was it for?" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Cab to airport" required />
      <Input label="Amount (₹)" type="number" inputMode="decimal" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
        Paid by
        <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className="h-12 rounded-2xl border border-line bg-card px-3 text-[16px] text-ink">
          {members.map((m) => (<option key={m.id} value={m.id}>{m.id === meId ? "You" : m.name}</option>))}
        </select>
      </label>
      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-chip p-1 text-xs font-bold">
        {(["equal", "exact", "percent", "shares"] as const).map((m) => (
          <button type="button" key={m} onClick={() => setMode(m)} className={`rounded-xl py-2 ${mode === m ? "bg-card shadow-sm" : "text-muted"}`}>
            {m === "equal" ? "Equally" : m === "exact" ? "Exact ₹" : m === "percent" ? "Percent" : "Shares"}
          </button>
        ))}
      </div>
      {members.map((m) => {
        const on = incl.includes(m.id);
        return (
          <div key={m.id} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-2 pl-3">
            <input type="checkbox" checked={on} onChange={() => setIncl(on ? incl.filter((x) => x !== m.id) : [...incl, m.id])} className="h-5 w-5 accent-[#F26B1D]" aria-label={`Include ${m.name}`} />
            <span className="flex-1 font-semibold">{m.id === meId ? "You" : m.name}</span>
            {mode === "equal" ? (
              <span className="text-sm text-muted tabular">{on && incl.length ? formatMoney(Math.round(total / incl.length)) : "—"}</span>
            ) : (
              <label className="flex items-center gap-1 text-sm">
                <input type="number" inputMode="decimal" step="0.01" disabled={!on} value={values[m.id] ?? ""} onChange={(e) => setValues({ ...values, [m.id]: e.target.value })} className="w-20 rounded-lg border border-line bg-bg px-2 py-1 text-right" />
                <span className="w-10 text-muted">{hint}</span>
              </label>
            )}
          </div>
        );
      })}
      <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
        Repeats
        <select value={repeat} onChange={(e) => setRepeat(e.target.value as typeof repeat)} className="h-12 rounded-2xl border border-line bg-card px-3 text-[16px] text-ink">
          <option value="none">Just once</option>
          <option value="weekly">Every week</option>
          <option value="monthly">Every month (rent, Wi-Fi, subscriptions)</option>
        </select>
      </label>
      {err && <p className="text-sm text-owe">{err}</p>}
      <Button size="lg" disabled={pending}>{pending ? "Saving…" : "Save expense"}</Button>
    </form>
  );
}

function SettleForm({ groupId, meId, members, transfers, done }: { groupId: string; meId: string; members: M[]; transfers: T[]; done: () => void }) {
  const mine = transfers.filter((t) => t.from === meId || t.to === meId);
  const [pending, start] = useTransition();
  const name = (id: string) => (id === meId ? "You" : members.find((m) => m.id === id)?.name ?? "?");
  if (!mine.length) return <p className="text-muted">You&apos;re all settled up in this group.</p>;
  return (
    <div className="flex flex-col gap-3">
      {mine.map((t) => {
        const to = members.find((m) => m.id === t.to);
        const link = t.from === meId && to?.upiId ? upiLink({ pa: to.upiId, pn: to.name, amount: t.amount, note: "Go Dutch settle up" }) : null;
        return (
          <div key={`${t.from}-${t.to}`} className="flex flex-col gap-2 rounded-3xl border border-line bg-card p-4">
            <p><b>{name(t.from)}</b> → <b>{name(t.to)}</b> <span className="float-right font-extrabold tabular">{formatMoney(t.amount)}</span></p>
            {link && <a href={link} className="inline-flex h-11 items-center justify-center rounded-2xl bg-brand font-semibold text-white">Pay {formatMoney(t.amount)} via UPI</a>}
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" className="flex-1" disabled={pending} onClick={() => start(async () => { await recordSettlement(groupId, t.from, t.to, t.amount, "upi"); done(); })}>
                Mark paid (UPI)
              </Button>
              <Button variant="secondary" size="sm" className="flex-1" disabled={pending} onClick={() => start(async () => { await recordSettlement(groupId, t.from, t.to, t.amount, "cash"); done(); })}>
                Paid in cash
              </Button>
            </div>
            {t.from === meId && <p className="text-xs text-muted">{name(t.to)} confirms when the money arrives.</p>}
          </div>
        );
      })}
      <p className="text-xs text-muted">Showing the fewest payments that settle everyone.</p>
    </div>
  );
}

function InviteForm({ groupId, invitePath, groupName }: { groupId: string; invitePath: string; groupName: string }) {
  const [err, setErr] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const url = typeof window !== "undefined" ? `${window.location.origin}${invitePath}` : invitePath;
  return (
    <div className="flex flex-col gap-3">
      <form action={(fd) => start(async () => { const r = await addMember(groupId, fd); setErr(r.error); })} className="flex gap-2">
        <Input name="name" placeholder="@username or a name" autoCapitalize="none" />
        <Button disabled={pending}>Add</Button>
      </form>
      {err && <p className="text-sm text-owe">{err}</p>}
      <ContactImport groupId={groupId} onError={setErr} />
      <p className="text-sm text-muted">Or share the invite link. People who join take over their name&apos;s balances.</p>
      <div className="flex gap-2">
        <a href={whatsappLink(`Join “${groupName}” on Go Dutch to split bills: ${url}`)} target="_blank" rel="noreferrer" className="inline-flex h-11 flex-1 items-center justify-center rounded-2xl bg-[#25D366] font-semibold text-white">WhatsApp</a>
        <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(url)}><Copy size={16} /> Copy</Button>
        <Button variant="secondary" onClick={async () => setQr(qr ? null : await QRCode.toDataURL(url, { margin: 1, width: 280 }))}>QR</Button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr && <img src={qr} alt="QR code to join the group" className="mx-auto w-56 rounded-xl bg-white p-2" />}
    </div>
  );
}

/* Contact Picker API (Chrome on Android). Hidden where the browser doesn't support it. */
function ContactImport({ groupId, onError }: { groupId: string; onError: (e: string | null) => void }) {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOk("contacts" in navigator && "ContactsManager" in window);
  }, []);
  if (!ok) return null;
  return (
    <Button
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        try {
          setBusy(true);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const picked: { name?: string[] }[] = await (navigator as any).contacts.select(["name", "tel"], { multiple: true });
          for (const c of picked) {
            const name = c.name?.[0]?.trim();
            if (!name) continue;
            const fd = new FormData();
            fd.set("name", name.slice(0, 40));
            const r = await addMember(groupId, fd);
            if (r.error) onError(r.error);
          }
        } catch {
          onError("Couldn't open your contacts.");
        } finally {
          setBusy(false);
        }
      }}
    >
      Import from phone contacts
    </Button>
  );
}
