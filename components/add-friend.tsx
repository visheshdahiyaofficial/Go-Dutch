"use client";
import { useRef, useState, useTransition } from "react";
import { AtSign } from "lucide-react";
import { addFriend } from "@/app/actions/groups";
import { Button } from "./ui";
import { toast } from "./toast";

export function AddFriend() {
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      action={(fd) =>
        start(async () => {
          const r = await addFriend(fd);
          setErr(r.error);
          if (!r.error && String(fd.get("username") ?? "").trim()) {
            toast("Friend added");
            form.current?.reset();
          }
        })
      }
      className="flex flex-col gap-1.5"
    >
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Friend&apos;s username</span>
          <AtSign size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input name="username" placeholder="username" autoCapitalize="none" autoCorrect="off" className="field h-12 w-full pl-9 pr-3" />
        </label>
        <Button loading={pending} className="!h-12">
          Add
        </Button>
      </div>
      {err && (
        <p role="alert" className="px-1 text-sm text-owe">
          {err}
        </p>
      )}
    </form>
  );
}
