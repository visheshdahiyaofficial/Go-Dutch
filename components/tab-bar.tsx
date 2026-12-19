"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, CircleUser, ScanLine, User, Users } from "lucide-react";

const tabs = [
  { href: "/groups", label: "Groups", Icon: Users },
  { href: "/friends", label: "Friends", Icon: User },
  { href: "/split/new", label: "Scan", Icon: ScanLine, primary: true },
  { href: "/activity", label: "Activity", Icon: Activity },
  { href: "/account", label: "Account", Icon: CircleUser },
];

export function TabBar() {
  const path = usePathname();
  if (path.startsWith("/split/") && path !== "/split/new") return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] border-t border-line bg-card/95 backdrop-blur safe-bottom">
      <ul className="flex h-16 items-stretch">
        {tabs.map(({ href, label, Icon, primary }) => {
          const active = path === href || (href !== "/split/new" && path.startsWith(href));
          return (
            <li key={href} className="flex flex-1">
              <Link href={href} className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? "text-brand" : "text-muted"}`}>
                {primary ? (
                  <span className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 ring-4 ring-bg">
                    <Icon size={26} />
                  </span>
                ) : (
                  <Icon size={22} />
                )}
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
