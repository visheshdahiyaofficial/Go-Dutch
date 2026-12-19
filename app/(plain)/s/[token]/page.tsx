import { notFound } from "next/navigation";
import { getBillState } from "@/app/actions/bills";
import { GuestJoin } from "@/components/guest-join";

export default async function GuestPage({ params }: PageProps<"/s/[token]">) {
  const { token } = await params;
  const state = await getBillState(token).catch(() => null);
  if (!state) notFound();
  return <GuestJoin initial={state} />;
}
