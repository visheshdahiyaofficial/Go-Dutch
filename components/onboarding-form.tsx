"use client";
import { useState } from "react";
import { setUsername } from "@/app/actions/groups";
import { Button, Input } from "./ui";

export function OnboardingForm({ next, username, phone, upiId }: { next: string; username: string; phone: string; upiId: string }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      action={async (fd) => {
        setBusy(true);
        const r = await setUsername(fd);
        setBusy(false);
        if (r.error) return setErr(r.error);
        // Full navigation so the server reads the fresh session.
        window.location.assign(next);
      }}
      className="flex flex-col gap-4"
    >
      <Input label="Username" name="username" defaultValue={username} autoCapitalize="none" required hint="3–24 letters, numbers, dots or underscores" />
      <Input label="Phone (for WhatsApp reminders)" name="phone" type="tel" defaultValue={phone} placeholder="+91 98765 43210" />
      <Input label="UPI ID (to receive money)" name="upiId" defaultValue={upiId} placeholder="name@okaxis" autoCapitalize="none" hint="Optional. Pay links to you use it." />
      {err && <p role="alert" className="text-sm text-owe">{err}</p>}
      <Button size="lg" loading={busy} className="mt-2">{busy ? "Saving…" : "Continue"}</Button>
    </form>
  );
}
