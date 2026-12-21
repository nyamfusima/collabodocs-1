"use client";

import { Suspense, useEffect, useState } from "react";
import { X } from "lucide-react";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { Button } from "@/components/ui/button";

export function AppShell({
  children,
  profile,
}: {
  children: React.ReactNode;
  profile: { email: string | null } | null;
}) {
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="hidden w-60 shrink-0 border-r lg:block">
        <Suspense fallback={<div className="bg-surface h-full" />}>
          <Sidebar profile={profile} />
        </Suspense>
      </aside>

      {navOpen && (
        <div
          id="mobile-nav"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
          className="fixed inset-0 z-40 lg:hidden"
        >
          <div className="bg-foreground/30 absolute inset-0" onClick={() => setNavOpen(false)} aria-hidden="true" />
          <div className="relative h-full w-64 border-r shadow-sm">
            <Suspense fallback={<div className="bg-surface h-full" />}>
              <Sidebar profile={profile} onNavigate={() => setNavOpen(false)} />
            </Suspense>
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-3 right-3"
              onClick={() => setNavOpen(false)}
              aria-label="Close navigation"
            >
              <X />
            </Button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Header profile={profile} onOpenNav={() => setNavOpen(true)} navOpen={navOpen} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
