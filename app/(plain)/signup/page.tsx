import { redirect } from "next/navigation";
import { getSession, googleEnabled } from "@/lib/auth";
import { SignupForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";

export default async function Signup({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/groups";
  if (await getSession()) redirect(next);
  return (
    <AuthShell title="Create your account" subtitle="Split bills with friends by who ate what. Free." back="/">
      <SignupForm next={next} google={googleEnabled} />
    </AuthShell>
  );
}
