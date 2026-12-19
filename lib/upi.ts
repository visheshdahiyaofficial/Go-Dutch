import { fromPaise } from "./money";

export function upiLink({ pa, pn, amount, note }: { pa: string; pn: string; amount: number; note?: string }) {
  const q = new URLSearchParams({ pa, pn, am: fromPaise(amount).toFixed(2), cu: "INR" });
  if (note) q.set("tn", note.slice(0, 50));
  return `upi://pay?${q.toString()}`;
}

/** App-specific links help on iPhone, where upi:// may have no default handler. */
export function upiAppLinks(link: string) {
  const qs = link.split("?")[1] ?? "";
  return [
    { name: "GPay", href: `tez://upi/pay?${qs}` },
    { name: "PhonePe", href: `phonepe://pay?${qs}` },
    { name: "Paytm", href: `paytmmp://pay?${qs}` },
  ];
}

export function isValidUpi(v: string) {
  return /^[\w.\-]{2,256}@[a-zA-Z][a-zA-Z0-9.]{1,64}$/.test(v.trim());
}

export function whatsappLink(text: string, phone?: string | null) {
  const p = phone ? phone.replace(/\D/g, "") : "";
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}
