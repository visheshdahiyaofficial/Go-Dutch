import { notFound } from "next/navigation";
import { getBillState } from "@/app/actions/bills";
import { listMyGroups } from "@/app/actions/groups";
import { getSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { SplitFlow } from "@/components/split-flow";
import { splitContacts } from "@/lib/contacts";

export default async function SplitPage({ params, searchParams }: PageProps<"/split/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const state = await getBillState(token).catch(() => null);
  if (!state) notFound();
  const session = await getSession();
  const [groups, contacts] = session ? await Promise.all([listMyGroups(), splitContacts(session.user.id, state.groupId)]) : [[], []];
  const step = (["items", "people", "claims", "result"] as const).find((s) => s === sp.step) ?? "items";
  return (
    <>
      <PageHeader title={state.bill.restaurant || "Split a bill"} back={session ? "/groups" : "/"} />
      <SplitFlow
        initial={state}
        initialStep={step}
        note={typeof sp.note === "string" ? sp.note : null}
        signedIn={Boolean(session)}
        groups={groups.map((g) => ({ id: g.id, name: g.name }))}
        contacts={contacts}
      />
    </>
  );
}
