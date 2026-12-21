"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateAccountPassword } from "@/lib/auth/password-recovery";
import { createClient } from "@/lib/supabase/client";

export function UpdatePasswordForm({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await updateAccountPassword(createClient(), password, confirmPassword);
      if (result.status === "invalid" || result.status === "failed") {
        setError(result.message);
        return;
      }
      setUpdated(true);
      router.refresh();
    } catch {
      setError("Unable to reach authentication. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-sm">
        <Brand className="mb-8 justify-center" />
        <section className="bg-surface rounded-lg border p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">Choose a new password</h1>
          <p className="text-muted-foreground mt-1 text-sm">Use at least 8 characters for your new password.</p>

          {!configured && (
            <div
              role="alert"
              className="mt-5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              Add the public Supabase environment variables and restart the app.
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="mt-5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {error}
            </div>
          )}
          {updated && (
            <div className="mt-5 space-y-3">
              <p
                role="status"
                className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
              >
                Your password has been updated.
              </p>
              <Button type="button" className="w-full" onClick={() => router.push("/dashboard")}>
                Continue to workspace
              </Button>
            </div>
          )}

          {!updated && (
            <form className="mt-6 space-y-4" onSubmit={submit}>
              <div className="space-y-1.5">
                <label htmlFor="newPassword" className="text-sm font-medium">
                  New password
                </label>
                <div className="relative">
                  <Input
                    id="newPassword"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={!configured || submitting}
                    required
                    className="pr-11"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-0 right-0"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((visible) => !visible)}
                    disabled={!configured || submitting}
                  >
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="confirmNewPassword" className="text-sm font-medium">
                  Confirm new password
                </label>
                <div className="relative">
                  <Input
                    id="confirmNewPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    disabled={!configured || submitting}
                    required
                    className="pr-11"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute top-0 right-0"
                    aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"}
                    aria-pressed={showConfirmPassword}
                    onClick={() => setShowConfirmPassword((visible) => !visible)}
                    disabled={!configured || submitting}
                  >
                    {showConfirmPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={!configured || submitting}>
                {submitting ? "Updating password..." : "Update password"}
              </Button>
            </form>
          )}

          <p className="text-muted-foreground mt-6 text-center text-sm">
            <Link href="/login" className="text-primary font-medium hover:underline">
              Back to sign in
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
