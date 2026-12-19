import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LinkButton } from "@/components/ui";

export default async function Home() {
  const s = await getSession();
  if (s) redirect("/groups");
  return (
    <main className="flex flex-1 flex-col gap-6 p-6">
      <div className="mt-8 flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={40} height={40} className="rounded-xl" />
        <span className="text-xl font-extrabold">Go Dutch</span>
      </div>
      <h1 className="text-4xl font-extrabold leading-tight">Split the bill by who ate what.</h1>
      <p className="text-lg text-muted">Snap the bill. Everyone says what they had. Go Dutch works out each share, GST and service charge included, and sends UPI pay links.</p>
      <div className="rounded-3xl bg-deep p-5 text-white">
        <p className="text-sm text-white/70">Lunch for 3 · ₹1,157.00</p>
        <div className="mt-3 flex flex-col gap-2 text-[15px]">
          <div className="flex justify-between"><span>You · paneer tikka, ½ naan</span><b className="tabular">₹376.27</b></div>
          <div className="flex justify-between"><span>Riya · ½ naan, ½ biryani</span><b className="tabular">₹247.54</b></div>
          <div className="flex justify-between"><span>Aman · beer, ½ biryani</span><b className="tabular">₹533.19</b></div>
        </div>
        <p className="mt-3 text-sm text-white/70">An equal split would make Riya overpay ₹138.</p>
      </div>
      <div className="mt-auto flex flex-col gap-3">
        <LinkButton href="/signup" size="lg">Create an account</LinkButton>
        <LinkButton href="/login" variant="secondary" size="lg">Sign in</LinkButton>
        <Link href="/split/new" className="text-center text-sm font-semibold text-teal">Try a sample bill without an account →</Link>
      </div>
    </main>
  );
}
