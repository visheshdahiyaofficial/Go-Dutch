"use client";
import { useTransition } from "react";
import { confirmSettlement } from "@/app/actions/groups";
import { Button } from "./ui";
import { toast } from "./toast";

export function ConfirmButton({ expenseId }: { expenseId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          await confirmSettlement(expenseId);
          toast("Marked as received");
        })
      }
    >
      Yes, received
    </Button>
  );
}
