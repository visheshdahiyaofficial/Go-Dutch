"use client";
import { useTransition } from "react";
import { confirmSettlement } from "@/app/actions/groups";
import { Button } from "./ui";

export function ConfirmButton({ expenseId }: { expenseId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" disabled={pending} onClick={() => start(() => confirmSettlement(expenseId))}>
      {pending ? "…" : "Yes, received"}
    </Button>
  );
}
