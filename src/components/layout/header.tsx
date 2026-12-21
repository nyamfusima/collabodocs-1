"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle, LogOut, Menu, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NotificationCenter } from "@/components/layout/notification-center";
import { createClient } from "@/lib/supabase/client";

type HeaderProps = {
  onOpenNav: () => void;
  navOpen: boolean;
  profile: { email: string | null } | null;
};

export function Header({ onOpenNav, navOpen, profile }: HeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) {
        console.error("Sign out failed", error);
        setSignOutError("Unable to sign out. Please try again.");
        return;
      }
      router.push("/login");
      router.refresh();
    } catch (error) {
      console.error("Sign out request failed", error);
      setSignOutError("Unable to sign out. Check your connection and try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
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
          {profile?.email && <NotificationCenter />}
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
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={signOut}
              aria-label={signingOut ? "Signing out" : "Sign out"}
              disabled={signingOut}
            >
              {signingOut ? <LoaderCircle className="animate-spin" /> : <LogOut />}
            </Button>
          )}
        </div>
      </header>
      {signOutError && (
        <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 sm:px-6">
          {signOutError}
        </p>
      )}
    </>
  );
}
