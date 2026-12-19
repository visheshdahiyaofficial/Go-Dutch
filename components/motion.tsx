"use client";
import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { animate, AnimatePresence, motion, useDragControls, useMotionValue, useTransform } from "motion/react";
import { X } from "lucide-react";
import { formatMoney } from "@/lib/money";

const subscribe = () => () => {};
/** true after hydration, without a setState-in-effect. */
export function useMounted() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

/**
 * Money that rolls to its new value on a spring. Interruptible: a new value mid-roll
 * retargets from wherever the number is, keeping its momentum.
 */
export function AnimatedMoney({ value, className = "", countUp = false, signed = false, delay = 0 }: { value: number; className?: string; countUp?: boolean; signed?: boolean; delay?: number }) {
  const mv = useMotionValue(countUp ? 0 : value);
  const text = useTransform(mv, (v) => {
    const r = Math.round(v);
    return `${signed && r > 0 ? "+" : signed && r < 0 ? "−" : ""}${formatMoney(signed ? Math.abs(r) : r)}`;
  });
  useEffect(() => {
    const c = animate(mv, value, { type: "spring", stiffness: 110, damping: 22, restDelta: 0.5, delay });
    return () => c.stop();
  }, [value, mv, delay]);
  return (
    <span className={`tabular ${className}`}>
      <span className="sr-only">{`${signed && value > 0 ? "+" : signed && value < 0 ? "−" : ""}${formatMoney(signed ? Math.abs(value) : value)}`}</span>
      <motion.span aria-hidden>{text}</motion.span>
    </span>
  );
}

/** Segmented control; the selection slides between options and can be retargeted mid-slide. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = "md",
  className = "",
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; disabled?: boolean }[];
  size?: "sm" | "md";
  className?: string;
  label?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={`grid rounded-xl bg-chip p-1 ${className}`} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`relative isolate rounded-lg px-2 font-medium transition-colors duration-200 disabled:opacity-40 ${size === "sm" ? "h-8 text-[13px]" : "h-9 text-sm"} ${on ? "text-ink" : "text-muted hover:text-ink"}`}
          >
            {on && <motion.span layoutId={`seg${id}`} className="absolute inset-0 -z-10 rounded-lg bg-card shadow-card" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Bottom sheet: springs up, drag the handle down (or tap outside, or Esc) to close. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const mounted = useMounted();
  const controls = useDragControls();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const back = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => panel.current?.focus());
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      back?.focus?.();
    };
  }, [open, onClose]);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="sheet" className="fixed inset-0 z-50" initial={false}>
          <motion.div className="absolute inset-0 bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 430, damping: 42 }}
            drag="y"
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.9 }}
            onDragEnd={(_, i) => (i.offset.y > 110 || i.velocity.y > 650) && onClose()}
            className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[90dvh] w-full max-w-(--col) flex-col rounded-t-[28px] bg-bg shadow-float outline-none lg:bottom-6 lg:rounded-[28px]"
          >
            <div onPointerDown={(e) => controls.start(e)} className="cursor-grab touch-none select-none active:cursor-grabbing">
              <div className="flex justify-center pb-1 pt-2.5">
                <span className="h-1 w-10 rounded-full bg-line" />
              </div>
              <div className="flex items-center justify-between px-5 pb-3 pt-1">
                <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
                <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-chip hover:text-ink">
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto overscroll-contain px-5 pb-6 safe-bottom">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Height-animated disclosure; reversing mid-way is smooth. */
export function Collapse({ open, children, className = "" }: { open: boolean; children: React.ReactNode; className?: string }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="c"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 42 }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The "split exactly" stamp: thumps onto the receipt once the numbers have landed. */
export function Stamp({ children, delay = 0.7 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ scale: 1.9, opacity: 0, rotate: -18 }}
      animate={{ scale: 1, opacity: 1, rotate: -7 }}
      transition={{ delay, type: "spring", stiffness: 560, damping: 20 }}
      className="pointer-events-none inline-flex flex-col items-center rounded-lg border-2 border-brand-ink px-2.5 py-1 text-center font-mono text-[10px] font-bold uppercase leading-tight tracking-[0.12em] text-brand-ink"
    >
      {children}
    </motion.div>
  );
}

/** Fades content in on mount (used for route changes; opacity only, so fixed bars stay put). */
export function FadeIn({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }} className={className}>
      {children}
    </motion.div>
  );
}
