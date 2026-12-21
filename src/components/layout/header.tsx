import { Menu, User } from "lucide-react";
import { Button } from "@/components/ui/button";

type HeaderProps = {
  onOpenNav: () => void;
  navOpen: boolean;
};

// The profile area is a static placeholder until authentication is wired up.
export function Header({ onOpenNav, navOpen }: HeaderProps) {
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
          <p className="text-sm font-medium">Guest</p>
          <p className="text-muted-foreground text-xs">Not signed in</p>
        </div>
        <span
          className="bg-accent text-accent-foreground flex size-8 items-center justify-center rounded-full"
          aria-hidden="true"
        >
          <User className="size-4" />
        </span>
      </div>
    </header>
  );
}
