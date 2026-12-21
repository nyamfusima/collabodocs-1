import type { Metadata } from "next";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = { title: "Sign in" };

// Placeholder UI only: the form is intentionally disabled until Supabase Auth is wired up.
export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <Brand className="mb-8 justify-center text-lg" />

        <div className="bg-surface rounded-lg border p-6">
          <h1 className="text-lg font-semibold tracking-tight">Sign in</h1>
          <p className="text-muted-foreground mt-1 text-sm">Authentication will be enabled in the next phase.</p>

          <form className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium">
                Email
              </label>
              <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" disabled />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              <Input id="password" type="password" autoComplete="current-password" disabled />
            </div>
            <Button type="submit" className="w-full" disabled>
              Sign in
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
