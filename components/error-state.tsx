"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw, WifiOff } from "lucide-react";
import { Button, buttonClass } from "./ui";

/** Shared fallback for route error boundaries: say what happened, offer a retry and a way out. */
export function ErrorState({ error, retry, home = "/groups" }: { error: unknown; retry: () => void; home?: string }) {
  const [retrying, setRetrying] = useState(false);
  useEffect(() => {
    console.error(error);
  }, [error]);
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-16 text-center" role="alert">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card text-owe shadow-card">
        <WifiOff size={24} />
      </span>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{offline ? "You're offline" : "That didn't load"}</h1>
        <p className="mx-auto mt-1.5 max-w-xs text-muted">
          {offline ? "Check your connection, then try again. Nothing you entered has been lost." : "Something went wrong on our side. Trying again usually fixes it."}
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          loading={retrying}
          onClick={() => {
            setRetrying(true);
            retry();
            setTimeout(() => setRetrying(false), 1500);
          }}
        >
          <RotateCcw size={16} /> Try again
        </Button>
        <Link href={home} className={buttonClass("secondary")}>
          Go home
        </Link>
      </div>
      {digest && <p className="font-mono text-[11px] text-muted/70">Ref {digest}</p>}
    </div>
  );
}
