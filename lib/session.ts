import { redirect } from "next/navigation";
import { getSession } from "./auth";

export type AppUser = { id: string; name: string; email: string; image?: string | null; username?: string | null; phone?: string | null; upiId?: string | null };

export async function requireUser(next?: string): Promise<AppUser> {
  const s = await getSession();
  if (!s) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  const u = s.user as AppUser;
  if (!u.username) redirect(`/onboarding${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return u;
}
