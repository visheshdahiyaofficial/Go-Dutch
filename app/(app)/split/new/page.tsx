import { PageHeader } from "@/components/ui";
import { Capture } from "@/components/capture";

export default async function NewSplit({ searchParams }: PageProps<"/split/new">) {
  const sp = await searchParams;
  const groupId = typeof sp.group === "string" ? sp.group : null;
  return (
    <>
      <PageHeader title="Scan a bill" back="/groups" />
      <Capture groupId={groupId} />
    </>
  );
}
