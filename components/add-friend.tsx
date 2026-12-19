"use client";
import { useState, useTransition } from "react";
import { addFriend } from "@/app/actions/groups";
import { Button, Input } from "./ui";

export function AddFriend() {
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form action={(fd) => start(async () => setErr((await addFriend(fd)).error))} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <Input name="username" placeholder="Add by @username" autoCapitalize="none" />
        <Button disabled={pending}>Add</Button>
      </div>
      {err && <p className="text-sm text-owe">{err}</p>}
    </form>
  );
}
