import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { joinGroup } from "@/app/actions/groups";

export default async function JoinGroup({ params }: PageProps<"/join/[token]">) {
  const { token } = await params;
  const s = await getSession();
  if (!s) redirect(`/signup?next=${encodeURIComponent(`/join/${token}`)}`);
  await joinGroup(token);
  return null;
}
