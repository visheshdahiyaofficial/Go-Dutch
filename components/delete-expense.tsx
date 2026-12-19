"use client";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteExpense } from "@/app/actions/groups";
import { Button } from "./ui";
import { Collapse } from "./motion";
import { toast } from "./toast";

/** Two-step delete, inline: no blocking browser dialog. */
export function DeleteExpense({ id }: { id: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col">
      <Collapse open={!asking}>
        <Button variant="ghost" className="w-full text-owe" onClick={() => setAsking(true)}>
          <Trash2 size={16} /> Delete expense
        </Button>
      </Collapse>
      <Collapse open={asking}>
        <div className="flex flex-col gap-3 rounded-2xl bg-owe/10 p-4">
          <p className="text-sm">Delete this expense? Everyone&apos;s balances update right away.</p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setAsking(false)} disabled={pending}>
              Keep it
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              loading={pending}
              onClick={() =>
                start(async () => {
                  await deleteExpense(id);
                  toast("Expense deleted");
                })
              }
            >
              Delete
            </Button>
          </div>
        </div>
      </Collapse>
    </div>
  );
}
