import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Logo } from "./logo";

/** Shared frame for sign-in, sign-up and onboarding: calm, centred, one task per screen. */
export function AuthShell({ title, subtitle, back, children }: { title: string; subtitle: string; back?: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col px-5 pb-10">
      <div className="flex h-14 items-center">
        {back && (
          <Link href={back} aria-label="Back" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full transition-[background-color,transform] hover:bg-chip active:scale-90">
            <ChevronLeft size={22} />
          </Link>
        )}
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
        <div className="mt-4 sm:mt-10">
          <Logo size={40} />
          <h1 className="mt-6 text-[30px] font-semibold leading-tight tracking-[-0.03em]">{title}</h1>
          <p className="mt-1.5 text-muted">{subtitle}</p>
        </div>
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}
