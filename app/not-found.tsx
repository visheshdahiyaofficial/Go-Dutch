import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-(--col) flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo size={44} />
      <div className="receipt-wrap w-full max-w-[18rem]">
        <div className="rounded-t-2xl bg-card px-5 pb-4 pt-5 font-mono text-sm">
          <p className="font-semibold uppercase tracking-[0.12em]">Page not found</p>
          <div className="my-3 border-t border-dashed border-line" />
          <div className="flex items-baseline gap-2 text-muted">
            <span>This page</span>
            <span className="leader" />
            <span>₹0.00</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-semibold">
            <span>Total</span>
            <span className="leader" />
            <span>404</span>
          </div>
        </div>
        <div className="receipt-edge" />
      </div>
      <p className="max-w-xs text-muted">The link may be old, or the split was deleted.</p>
      <div className="flex gap-2">
        <Link href="/" className={buttonClass("primary")}>
          Go home
        </Link>
        <Link href="/split/new" className={buttonClass("secondary")}>
          Split a bill
        </Link>
      </div>
    </main>
  );
}
