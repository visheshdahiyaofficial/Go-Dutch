"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check } from "lucide-react";

type T = { id: number; text: string; tone: "ok" | "warn" };
let items: T[] = [];
let listeners: ((t: T[]) => void)[] = [];
let seq = 0;
const emit = () => listeners.forEach((l) => l(items));
function dismiss(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

/** Small confirmation that appears above the tab bar, e.g. toast("Link copied"). */
export function toast(text: string, tone: "ok" | "warn" = "ok") {
  const t = { id: ++seq, text, tone };
  items = [...items.slice(-2), t];
  emit();
  setTimeout(() => dismiss(t.id), 2800);
}

export function Toaster() {
  const [list, setList] = useState<T[]>([]);
  useEffect(() => {
    listeners.push(setList);
    return () => {
      listeners = listeners.filter((l) => l !== setList);
    };
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[70] mx-auto flex w-full max-w-(--col) flex-col items-center gap-2 px-4 lg:bottom-8">
      <AnimatePresence initial={false}>
        {list.map((t) => (
          <motion.button
            key={t.id}
            layout
            type="button"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.7}
            onDragEnd={(_, i) => Math.abs(i.offset.x) > 70 && dismiss(t.id)}
            onClick={() => dismiss(t.id)}
            className="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-2xl bg-primary py-2.5 pl-2.5 pr-4 text-left text-sm font-medium text-on-primary shadow-float"
          >
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${t.tone === "ok" ? "bg-brand text-white" : "bg-on-primary/15"}`}>
              {t.tone === "ok" ? <Check size={14} strokeWidth={3} /> : <AlertCircle size={15} />}
            </span>
            {t.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
