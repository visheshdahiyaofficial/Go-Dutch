import { redirect } from "next/navigation";
import { getSession, googleEnabled } from "@/lib/auth";
import { LoginForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/groups";
  if (await getSession()) redirect(next);
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to see your groups and what you're owed." back="/">
      <LoginForm next={next} google={googleEnabled} />
    </AuthShell>
  );
}
