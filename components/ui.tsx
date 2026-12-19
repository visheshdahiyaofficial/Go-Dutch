import Link from "next/link";
import { formatMoney } from "@/lib/money";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "md" | "lg" | "sm" };

const variants = {
  primary: "bg-brand text-white hover:bg-brand-ink active:bg-brand-ink disabled:opacity-50",
  secondary: "bg-card text-ink border border-line hover:bg-chip disabled:opacity-50",
  ghost: "text-ink hover:bg-chip disabled:opacity-50",
  danger: "bg-owe text-white disabled:opacity-50",
};
const sizes = { sm: "h-9 px-3 text-sm", md: "h-11 px-4 text-[15px]", lg: "h-13 px-5 text-base" };

export function Button({ variant = "primary", size = "md", className = "", ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-colors ${variants[variant]} ${sizes[size]} ${className}`}
    />
  );
}

export function LinkButton({ href, variant = "primary", size = "md", className = "", children }: { href: string; variant?: keyof typeof variants; size?: keyof typeof sizes; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={`inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-colors ${variants[variant]} ${sizes[size]} ${className}`}>
      {children}
    </Link>
  );
}

export function Card({ className = "", children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...p} className={`rounded-3xl border border-line bg-card p-4 ${className}`}>
      {children}
    </div>
  );
}

export function Input({ label, className = "", ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const input = (
    <input
      {...p}
      className={`h-12 w-full rounded-2xl border border-line bg-card px-4 text-[16px] text-ink outline-none placeholder:text-muted focus:border-brand ${className}`}
    />
  );
  if (!label) return input;
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
      {label}
      {input}
    </label>
  );
}

const palette = ["#F26B1D", "#1F6F78", "#7C3AED", "#DB2777", "#0EA5E9", "#65A30D", "#CA8A04", "#B4233F"];
export function Avatar({ name, size = 40, image }: { name: string; size?: number; image?: string | null }) {
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
  const color = palette[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length];
  if (image)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ width: size, height: size, background: color, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}

/** Balance text: green when you get money back, rose when you owe. */
export function Balance({ amount, className = "" }: { amount: number; className?: string }) {
  if (amount === 0) return <span className={`text-muted ${className}`}>settled up</span>;
  return (
    <span className={`tabular font-semibold ${amount > 0 ? "text-owed" : "text-owe"} ${className}`}>
      {amount > 0 ? "you get back " : "you owe "}
      {formatMoney(Math.abs(amount))}
    </span>
  );
}

export function PageHeader({ title, back, action }: { title: string; back?: string; action?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-bg/90 px-4 backdrop-blur">
      {back && (
        <Link href={back} aria-label="Back" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full hover:bg-chip">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </Link>
      )}
      <h1 className="flex-1 truncate text-lg font-bold">{title}</h1>
      {action}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}
