"use client";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { Segmented, useMounted } from "./motion";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  return (
    <Segmented
      label="Theme"
      value={mounted ? ((theme as "light" | "dark" | "system") ?? "system") : "system"}
      onChange={setTheme}
      options={[
        { value: "light", label: <span className="flex items-center justify-center gap-1.5"><Sun size={15} /> Light</span> },
        { value: "dark", label: <span className="flex items-center justify-center gap-1.5"><Moon size={15} /> Dark</span> },
        { value: "system", label: <span className="flex items-center justify-center gap-1.5"><Monitor size={15} /> Auto</span> },
      ]}
    />
  );
}
