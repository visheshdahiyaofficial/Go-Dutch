"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button, Input } from "./ui";

function Divider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted" role="separator">
      <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
    </div>
  );
}

function GoogleButton({ next }: { next: string }) {
  return (
    <Button variant="secondary" size="lg" className="w-full" onClick={() => authClient.signIn.social({ provider: "google", callbackURL: `/onboarding?next=${encodeURIComponent(next)}` })}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
      Continue with Google
    </Button>
  );
}

export function LoginForm({ next, google }: { next: string; google: boolean }) {
  const router = useRouter();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = id.includes("@") && id.indexOf("@") > 0
      ? await authClient.signIn.email({ email: id.trim(), password: pw })
      : await authClient.signIn.username({ username: id.trim().replace(/^@/, "").toLowerCase(), password: pw });
    setBusy(false);
    if (r.error) return setErr(r.error.message ?? "Wrong username or password.");
    router.push(next);
    router.refresh();
  }
  return (
    <div className="flex flex-col gap-5">
      {google && <GoogleButton next={next} />}
      {google && <Divider />}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Input label="Username or email" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" autoCapitalize="none" required />
        <Input label="Password" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
        {err && <p role="alert" className="text-sm text-owe">{err}</p>}
        <Button size="lg" loading={busy} className="mt-2">{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
      <p className="text-center text-sm text-muted">New here? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-semibold text-ink underline underline-offset-4">Create an account</Link></p>
    </div>
  );
}

export function SignupForm({ next, google }: { next: string; google: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", username: "", email: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const username = f.username.trim().replace(/^@/, "").toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(username)) return setErr("Usernames use 3–24 letters, numbers, dots or underscores.");
    setBusy(true);
    setErr(null);
    const r = await authClient.signUp.email({ name: f.name.trim(), email: f.email.trim(), password: f.password, username, displayUsername: username });
    setBusy(false);
    if (r.error) return setErr(r.error.message ?? "Couldn't create the account.");
    router.push(`/onboarding?next=${encodeURIComponent(next)}`);
    router.refresh();
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="flex flex-col gap-5">
      {google && <GoogleButton next={next} />}
      {google && <Divider />}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Input label="Your name" value={f.name} onChange={set("name")} autoComplete="name" required />
        <Input label="Username" value={f.username} onChange={set("username")} placeholder="@riya" autoCapitalize="none" autoComplete="username" required />
        <Input label="Email" type="email" value={f.email} onChange={set("email")} autoComplete="email" required />
        <Input label="Password (8+ characters)" type="password" value={f.password} onChange={set("password")} minLength={8} autoComplete="new-password" required />
        {err && <p role="alert" className="text-sm text-owe">{err}</p>}
        <Button size="lg" loading={busy} className="mt-2">{busy ? "Creating…" : "Create account"}</Button>
      </form>
      <p className="text-center text-sm text-muted">Have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-ink underline underline-offset-4">Sign in</Link></p>
    </div>
  );
}
