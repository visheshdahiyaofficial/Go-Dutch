"use client";
import { useTransition } from "react";
import { stopRecurring } from "@/app/actions/groups";

export function StopRecurring({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => stopRecurring(id))} className="rounded-full bg-chip px-3 py-1 text-xs font-bold text-muted">
      {pending ? "Stopping…" : "Stop"}
    </button>
  );
}
