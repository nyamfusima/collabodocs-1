"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, enabled: true },
  { href: "/dashboard", label: "Shared with me", icon: Users, enabled: false },
] as const;

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="bg-surface flex h-full flex-col gap-6 p-4">
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className="focus-visible:outline-ring rounded-md px-1 py-1 focus-visible:outline-2"
      >
        <Brand />
      </Link>

      <nav aria-label="Primary" className="flex flex-col gap-1">
        {navItems.map(({ href, label, icon: Icon, enabled }) => {
          const base = "flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium";

          if (!enabled) {
            return (
              <span
                key={label}
                aria-disabled="true"
                className={cn(base, "text-muted-foreground/70 cursor-not-allowed")}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
                <span className="bg-muted ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">
                  Soon
                </span>
              </span>
            );
          }

          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={label}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                base,
                "focus-visible:outline-ring focus-visible:outline-2",
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
