import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import type { AppUser } from "@/lib/session";
import { OnboardingForm } from "@/components/onboarding-form";
import { AuthShell } from "@/components/auth-shell";

export default async function Onboarding({ searchParams }: PageProps<"/onboarding">) {
  const s = await getSession();
  if (!s) redirect("/login");
  const u = s.user as AppUser;
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/groups";
  if (u.username) redirect(next); // UPI ID is optional, so never loop on it
  const suggested = u.username ?? u.email.split("@")[0].toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 20);
  return (
    <AuthShell title="Almost there" subtitle="Friends find you by your @username, and pay links use your UPI ID.">
      <OnboardingForm next={next} username={suggested} phone={u.phone ?? ""} upiId={u.upiId ?? ""} />
    </AuthShell>
  );
}
