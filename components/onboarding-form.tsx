"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { setUsername } from "@/app/actions/groups";
import { Button, Input } from "./ui";

export function OnboardingForm({ next, username, phone, upiId }: { next: string; username: string; phone: string; upiId: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      action={async (fd) => {
        setBusy(true);
        const r = await setUsername(fd);
        setBusy(false);
        if (r.error) return setErr(r.error);
        router.push(next);
        router.refresh();
      }}
      className="flex flex-col gap-3"
    >
      <Input label="Username" name="username" defaultValue={username} autoCapitalize="none" required />
      <Input label="Phone (for WhatsApp reminders)" name="phone" type="tel" defaultValue={phone} placeholder="+91 98765 43210" />
      <Input label="UPI ID (to receive money)" name="upiId" defaultValue={upiId} placeholder="name@okaxis" autoCapitalize="none" />
      {err && <p className="text-sm text-owe">{err}</p>}
      <Button size="lg" disabled={busy}>{busy ? "Saving…" : "Continue"}</Button>
    </form>
  );
}
