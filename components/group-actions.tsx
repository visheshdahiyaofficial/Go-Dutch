"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Copy, HandCoins, Plus, QrCode, ScanLine, UserPlus } from "lucide-react";
import { addExpense, addMember, recordSettlement, type SplitMode } from "@/app/actions/groups";
import { formatMoney, toPaise } from "@/lib/money";
import { upiLink, whatsappLink } from "@/lib/upi";
import { Button, Input, Select, buttonClass } from "./ui";
import { Collapse, Segmented, Sheet } from "./motion";
import { toast } from "./toast";

type M = { id: string; name: string; upiId: string | null };
type T = { from: string; to: string; amount: number };

export function GroupActions({ groupId, meId, members, transfers, invitePath, groupName, scanHref }: { groupId: string; meId: string; members: M[]; transfers: T[]; invitePath: string; groupName: string; scanHref: string }) {
  const [open, setOpen] = useState<null | "expense" | "settle" | "invite">(null);
  const close = useCallback(() => setOpen(null), []);
  const tile = "flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3 text-[13px] font-medium transition-[transform,background-color,opacity] duration-150 active:scale-[0.96]";
  return (
    <>
      <div className="grid grid-cols-4 gap-2">
        <Link href={scanHref} className={`${tile} bg-primary text-on-primary hover:opacity-90`}>
          <ScanLine size={20} /> Scan bill
        </Link>
        <button type="button" onClick={() => setOpen("expense")} className={`${tile} bg-card shadow-card hover:bg-chip`}>
          <Plus size={20} /> Expense
        </button>
        <button type="button" onClick={() => setOpen("settle")} className={`${tile} bg-card shadow-card hover:bg-chip`}>
          <HandCoins size={20} /> Settle up
        </button>
        <button type="button" onClick={() => setOpen("invite")} className={`${tile} bg-card shadow-card hover:bg-chip`}>
          <UserPlus size={20} /> Invite
        </button>
      </div>
      <Sheet open={open === "expense"} onClose={close} title="Add an expense">
        <ExpenseForm
          groupId={groupId}
          meId={meId}
          members={members}
          done={() => {
            close();
            toast("Expense added");
          }}
        />
      </Sheet>
      <Sheet open={open === "settle"} onClose={close} title="Settle up">
        <SettleForm
          groupId={groupId}
          meId={meId}
          members={members}
          transfers={transfers}
          done={() => {
            close();
            toast("Payment recorded");
          }}
        />
      </Sheet>
      <Sheet open={open === "invite"} onClose={close} title={`Add people to ${groupName}`}>
        <InviteForm groupId={groupId} invitePath={invitePath} groupName={groupName} />
      </Sheet>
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
      <Select label="Paid by" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.id === meId ? "You" : m.name}
          </option>
        ))}
      </Select>
      <Segmented
        size="sm"
        label="How to split"
        value={mode}
        onChange={setMode}
        options={[
          { value: "equal", label: "Equally" },
          { value: "exact", label: "Exact ₹" },
          { value: "percent", label: "Percent" },
          { value: "shares", label: "Shares" },
        ]}
      />
      {members.map((m) => {
        const on = incl.includes(m.id);
        return (
          <div key={m.id} className={`flex items-center gap-3 rounded-xl bg-card py-2 pl-3 pr-2 shadow-card transition-opacity ${on ? "" : "opacity-60"}`}>
            <input type="checkbox" checked={on} onChange={() => setIncl(on ? incl.filter((x) => x !== m.id) : [...incl, m.id])} className="h-5 w-5 accent-(--brand)" aria-label={`Include ${m.name}`} />
            <span className="flex-1 font-medium">{m.id === meId ? "You" : m.name}</span>
            {mode === "equal" ? (
              <span className="text-sm text-muted tabular">{on && incl.length ? formatMoney(Math.round(total / incl.length)) : "—"}</span>
            ) : (
              <label className="flex items-center gap-1 text-sm">
                <input type="number" inputMode="decimal" step="0.01" disabled={!on} value={values[m.id] ?? ""} onChange={(e) => setValues({ ...values, [m.id]: e.target.value })} className="field money h-9 w-24 px-2 text-right" />
                <span className="w-10 text-muted">{hint}</span>
              </label>
            )}
          </div>
        );
      })}
      <Select label="Repeats" value={repeat} onChange={(e) => setRepeat(e.target.value as typeof repeat)}>
        <option value="none">Just once</option>
        <option value="weekly">Every week</option>
        <option value="monthly">Every month (rent, Wi-Fi, subscriptions)</option>
      </Select>
      {err && <p role="alert" className="text-sm text-owe">{err}</p>}
      <Button size="lg" loading={pending} className="mt-1">{pending ? "Saving…" : "Save expense"}</Button>
    </form>
  );
}

function SettleForm({ groupId, meId, members, transfers, done }: { groupId: string; meId: string; members: M[]; transfers: T[]; done: () => void }) {
  const mine = transfers.filter((t) => t.from === meId || t.to === meId);
  const [pending, start] = useTransition();
  const name = (id: string) => (id === meId ? "You" : members.find((m) => m.id === id)?.name ?? "?");
  if (!mine.length) return <p className="py-6 text-center text-muted">You&apos;re all settled up in this group. Nice.</p>;
  return (
    <div className="flex flex-col gap-3">
      {mine.map((t) => {
        const to = members.find((m) => m.id === t.to);
        const link = t.from === meId && to?.upiId ? upiLink({ pa: to.upiId, pn: to.name, amount: t.amount, note: "Go Dutch settle up" }) : null;
        return (
          <div key={`${t.from}-${t.to}`} className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-card">
            <p className="flex items-center gap-2"><span className="font-medium">{name(t.from)}</span> <span className="text-muted">pays</span> <span className="font-medium">{name(t.to)}</span> <span className="money ml-auto text-lg font-semibold">{formatMoney(t.amount)}</span></p>
            {link && <a href={link} className={buttonClass("primary", "md")}>Pay {formatMoney(t.amount)} by UPI</a>}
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
      <form action={(fd) => start(async () => { const r = await addMember(groupId, fd); setErr(r.error); if (!r.error) toast("Added to the group"); })} className="flex gap-2">
        <Input name="name" placeholder="@username or a name" autoCapitalize="none" />
        <Button loading={pending}>Add</Button>
      </form>
      {err && <p className="text-sm text-owe">{err}</p>}
      <ContactImport groupId={groupId} onError={setErr} />
      <p className="text-sm text-muted">Or share the invite link. People who join take over their name&apos;s balances.</p>
      <div className="flex gap-2">
        <a href={whatsappLink(`Join “${groupName}” on Go Dutch to split bills: ${url}`)} target="_blank" rel="noreferrer" className={buttonClass("primary", "md", "flex-1")}>Share on WhatsApp</a>
        <Button variant="secondary" aria-label="Copy invite link" onClick={() => navigator.clipboard?.writeText(url).then(() => toast("Invite link copied")).catch(() => toast("Couldn't copy", "warn"))}><Copy size={16} /></Button>
        <Button variant="secondary" aria-label={qr ? "Hide QR code" : "Show QR code"} aria-expanded={Boolean(qr)} onClick={async () => setQr(qr ? null : await QRCode.toDataURL(url, { margin: 1, width: 280 }))}><QrCode size={16} /></Button>
      </div>
      <Collapse open={Boolean(qr)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr && <img src={qr} alt="QR code to join the group" className="mx-auto mt-1 w-56 rounded-2xl bg-white p-3 shadow-card" />}
      </Collapse>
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
