"use client";
import { useTransition } from "react";
import { stopRecurring } from "@/app/actions/groups";
import { Button } from "./ui";
import { toast } from "./toast";

export function StopRecurring({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="soft"
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          await stopRecurring(id);
          toast("It won't repeat again");
        })
      }
    >
      Stop
    </Button>
  );
}
