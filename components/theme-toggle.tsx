"use client";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);
  return (
    <div className="grid grid-cols-3 gap-1 rounded-2xl bg-chip p-1 text-sm font-semibold">
      {(["light", "dark", "system"] as const).map((t) => (
        <button key={t} onClick={() => setTheme(t)} className={`rounded-xl py-2 capitalize ${mounted && theme === t ? "bg-card shadow-sm" : "text-muted"}`}>{t}</button>
      ))}
    </div>
  );
}
