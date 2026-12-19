"use client";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "./ui";

export function SignOut() {
  const router = useRouter();
  return (
    <Button variant="ghost" className="text-owe" onClick={async () => { await authClient.signOut(); router.push("/"); router.refresh(); }}>
      Sign out
    </Button>
  );
}
