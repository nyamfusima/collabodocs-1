"use client";

import { useRouter } from "next/navigation";
import { LogOut, Menu, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type HeaderProps = {
  onOpenNav: () => void;
  navOpen: boolean;
  profile: { email: string | null } | null;
};

export function Header({ onOpenNav, navOpen, profile }: HeaderProps) {
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="bg-surface flex h-14 shrink-0 items-center justify-between border-b px-4 sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenNav}
        aria-label="Open navigation"
        aria-expanded={navOpen}
        aria-controls="mobile-nav"
      >
        <Menu />
      </Button>

      <div className="ml-auto flex items-center gap-3">
        <div className="hidden text-right leading-tight sm:block">
          <p className="text-sm font-medium">{profile?.email ? "Signed in" : "Guest"}</p>
          <p className="text-muted-foreground text-xs">{profile?.email ?? "Not signed in"}</p>
        </div>
        <span
          className="bg-accent text-accent-foreground flex size-8 items-center justify-center rounded-full"
          aria-hidden="true"
        >
          <User className="size-4" />
        </span>
        {profile?.email && (
          <Button type="button" variant="ghost" size="icon" onClick={signOut} aria-label="Sign out">
            <LogOut />
          </Button>
        )}
      </div>
    </header>
  );
}
