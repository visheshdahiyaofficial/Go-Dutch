import { redirect } from "next/navigation";
import { getSession, googleEnabled } from "@/lib/auth";
import { SignupForm } from "@/components/auth-forms";
import { PageHeader } from "@/components/ui";

export default async function Signup({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/groups";
  if (await getSession()) redirect(next);
  return (
    <>
      <PageHeader title="Create your account" back="/" />
      <main className="p-5"><SignupForm next={next} google={googleEnabled} /></main>
    </>
  );
}
