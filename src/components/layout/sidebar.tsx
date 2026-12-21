"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Files, FolderOpen, Users } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "All documents", filter: "all", icon: Files },
  { href: "/dashboard?filter=owned", label: "My documents", filter: "owned", icon: FolderOpen },
  { href: "/dashboard?filter=shared", label: "Shared with me", filter: "shared", icon: Users },
] as const;

export function Sidebar({
  onNavigate,
  profile,
}: {
  onNavigate?: () => void;
  profile: { email: string | null } | null;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filter = searchParams.get("filter") ?? "all";

  return (
    <div className="bg-surface flex h-full flex-col p-3">
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className="focus-visible:outline-ring mx-1 rounded-md px-2 py-2 focus-visible:outline-2"
      >
        <Brand />
      </Link>

      <div className="text-muted-foreground mt-5 px-3 pb-2 text-[11px] font-semibold tracking-wide uppercase">
        Workspace
      </div>
      <nav aria-label="Primary" className="flex flex-col gap-0.5">
        {navItems.map(({ href, label, filter: itemFilter, icon: Icon }) => {
          const base = "flex h-9 items-center gap-3 rounded-md px-3 text-[13px] font-medium";
          const active = pathname === "/dashboard" && filter === itemFilter;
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

      <div className="mt-auto border-t pt-4">
        <div className="flex items-center gap-3 px-2">
          <span className="bg-accent text-accent-foreground flex size-9 shrink-0 items-center justify-center rounded-full">
            {profile?.email ? profile.email.slice(0, 2).toUpperCase() : "?"}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{profile?.email ? "Signed in" : "Guest"}</p>
            <p className="text-muted-foreground truncate text-xs">{profile?.email ?? "Not signed in"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
