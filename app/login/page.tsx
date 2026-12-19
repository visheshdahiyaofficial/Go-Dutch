import { redirect } from "next/navigation";
import { getSession, googleEnabled } from "@/lib/auth";
import { LoginForm } from "@/components/auth-forms";
import { PageHeader } from "@/components/ui";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/groups";
  if (await getSession()) redirect(next);
  return (
    <>
      <PageHeader title="Sign in" back="/" />
      <main className="p-5"><LoginForm next={next} google={googleEnabled} /></main>
    </>
  );
}
