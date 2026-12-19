"use client";
import { useTransition } from "react";
import { deleteExpense } from "@/app/actions/groups";
import { Button } from "./ui";

export function DeleteExpense({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" className="text-owe" disabled={pending} onClick={() => { if (confirm("Delete this expense?")) start(() => deleteExpense(id)); }}>
      Delete expense
    </Button>
  );
}
