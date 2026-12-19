import Link from "next/link";
import { ChevronDown, ChevronLeft } from "lucide-react";
import { formatMoney } from "@/lib/money";

/* ------------------------------------------------------------------ buttons */

type Variant = "primary" | "brand" | "secondary" | "soft" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-semibold tracking-[-0.01em] transition-[transform,background-color,box-shadow,color,opacity,filter] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45";
const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary hover:opacity-90",
  brand: "bg-brand text-white hover:brightness-105 shadow-[0_10px_24px_-12px_var(--brand)]",
  secondary: "bg-card text-ink shadow-card hover:bg-chip",
  soft: "bg-chip text-ink hover:bg-line",
  ghost: "text-ink hover:bg-chip",
  danger: "bg-owe text-white hover:opacity-90",
};
const sizes: Record<Size, string> = {
  sm: "h-9 rounded-lg px-3 text-[13px]",
  md: "h-11 rounded-xl px-4 text-[15px]",
  lg: "h-[52px] rounded-2xl px-5 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${className}`;
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />;
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean };

export function Button({ variant = "primary", size = "md", loading = false, className = "", children, disabled, ...p }: BtnProps) {
  return (
    <button {...p} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, className)}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function LinkButton({ href, variant = "primary", size = "md", className = "", children }: { href: string; variant?: Variant; size?: Size; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------ surfaces */

export function Card({ className = "", children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...p} className={`rounded-2xl bg-card p-4 shadow-card ${className}`}>
      {children}
    </div>
  );
}

/** Grouped rows in one surface, separated by hairlines (instead of a card per row). */
export function List({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`divide-y divide-line overflow-hidden rounded-2xl bg-card shadow-card ${className}`}>{children}</div>;
}
export const rowClass = "flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-chip/60 active:bg-chip";

export function SectionTitle({ children, action, className = "" }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={`flex items-end justify-between gap-3 px-1 ${className}`}>
      <h2 className="text-[13px] font-medium text-muted">{children}</h2>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ fields */

export function Input({ label, hint, className = "", ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  const input = <input {...p} className={`field h-12 w-full px-3.5 text-[16px] ${className}`} />;
  if (!label) return input;
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-muted">{label}</span>
      {input}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Select({ label, className = "", children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const select = (
    <span className="relative block">
      <select {...p} className={`field h-12 w-full appearance-none pl-3.5 pr-10 text-[16px] ${className}`}>
        {children}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
    </span>
  );
  if (!label) return select;
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-muted">{label}</span>
      {select}
    </label>
  );
}

/* ------------------------------------------------------------------ people & money */

// Eight hues that hold white initials at ≥4.5:1 and stay distinct from each other.
const palette = ["#C8501F", "#2C7A6B", "#5856C9", "#B83C72", "#2F6FAE", "#5E7F24", "#9A6212", "#8452AE"];
function hue(name: string) {
  let h = 2166136261;
  for (const ch of name.trim().toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return palette[(h >>> 0) % palette.length];
}

export function Avatar({ name, size = 40, image, className = "" }: { name: string; size?: number; image?: string | null; className?: string }) {
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
  if (image)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" width={size} height={size} className={`shrink-0 rounded-full object-cover ${className}`} style={{ width: size, height: size }} />;
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-tight text-white ${className}`}
      style={{ width: size, height: size, background: hue(name), fontSize: Math.round(size * 0.38) }}
    >
      {initials}
    </span>
  );
}

export function AvatarStack({ names, size = 24, max = 4 }: { names: string[]; size?: number; max?: number }) {
  const shown = names.slice(0, max);
  return (
    <span className="flex items-center">
      {shown.map((n, i) => (
        <Avatar key={`${n}${i}`} name={n} size={size} className={`ring-2 ring-card ${i ? "-ml-1.5" : ""}`} />
      ))}
      {names.length > max && <span className="-ml-1.5 flex items-center justify-center rounded-full bg-chip text-[10px] font-semibold text-muted ring-2 ring-card" style={{ width: size, height: size }}>+{names.length - max}</span>}
    </span>
  );
}

export function Money({ amount, signed = false, className = "" }: { amount: number; signed?: boolean; className?: string }) {
  return (
    <span className={`tabular ${className}`}>
      {signed && amount > 0 ? "+" : signed && amount < 0 ? "−" : ""}
      {formatMoney(Math.abs(amount))}
    </span>
  );
}

/** Balance text: green when you get money back, rose when you owe. */
export function Balance({ amount, className = "" }: { amount: number; className?: string }) {
  if (amount === 0) return <span className={`text-muted ${className}`}>settled up</span>;
  return (
    <span className={`tabular ${amount > 0 ? "text-owed" : "text-owe"} ${className}`}>
      {amount > 0 ? "you get back " : "you owe "}
      <span className="font-semibold">{formatMoney(Math.abs(amount))}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ page chrome */

export function PageHeader({ title, back, action }: { title: React.ReactNode; back?: string; action?: React.ReactNode }) {
  return (
    <header className="header-scroll sticky top-0 z-20 flex h-14 items-center gap-1 px-2 backdrop-blur-xl">
      {back ? (
        <Link href={back} aria-label="Back" className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition-[background-color,transform] duration-150 hover:bg-chip active:scale-90">
          <ChevronLeft size={22} />
        </Link>
      ) : (
        <span className="w-2" />
      )}
      <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight">{title}</h1>
      {action && <div className="flex items-center gap-1 pr-1">{action}</div>}
    </header>
  );
}

export function Empty({ title, children, icon, action }: { title: string; children?: React.ReactNode; icon?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      {icon && <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-card text-muted shadow-card">{icon}</div>}
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="max-w-xs text-sm text-muted">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton ${className}`} />;
}

/** A big, typographic balance: the number is the hero, no card around it. */
export function Hero({ label, children, sub }: { label: string; children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <section className="px-1 pb-1 pt-2">
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <div className="mt-1 text-[40px] font-semibold leading-[1.05] tracking-[-0.035em]">{children}</div>
      {sub && <div className="mt-2 text-sm text-muted">{sub}</div>}
    </section>
  );
}
