"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPublicEnv } from "@/lib/env";
import { registerAccount } from "@/lib/auth/registration";
import { createClient } from "@/lib/supabase/client";

export function RegistrationForm({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationPending, setConfirmationPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await registerAccount(
        createClient(),
        { fullName, email, password, confirmPassword },
        getPublicEnv().NEXT_PUBLIC_APP_URL,
      );

      if (result.status === "invalid" || result.status === "failed") {
        setError(result.message);
        return;
      }

      if (result.status === "authenticated") {
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      setConfirmationPending(true);
    } catch {
      setError("Unable to reach authentication. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-md">
        <Brand className="mb-8 justify-center text-lg" />
        <section className="bg-surface rounded-lg border p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">Create your account</h1>
          <p className="text-muted-foreground mt-1 text-sm">Get started with your own CollabDocs workspace.</p>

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

          {confirmationPending ? (
            <div
              role="status"
              className="mt-6 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              <p className="font-medium">Check your inbox to verify your email.</p>
              <p className="mt-1">Use the confirmation link to finish creating your account and open your workspace.</p>
            </div>
          ) : (
            <form className="mt-6 space-y-4" onSubmit={submit}>
              <div className="space-y-1.5">
                <label htmlFor="fullName" className="text-sm font-medium">
                  Full name
                </label>
                <Input
                  id="fullName"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  disabled={!configured || submitting}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="registerEmail" className="text-sm font-medium">
                  Email
                </label>
                <Input
                  id="registerEmail"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={!configured || submitting}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="registerPassword" className="text-sm font-medium">
                  Password
                </label>
                <div className="relative">
                  <Input
                    id="registerPassword"
                    name="password"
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
                <p className="text-muted-foreground text-xs">Use at least 8 characters.</p>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="confirmPassword" className="text-sm font-medium">
                  Confirm password
                </label>
                <div className="relative">
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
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
                {submitting ? "Creating account..." : "Create account"}
              </Button>
            </form>
          )}

          <p className="text-muted-foreground mt-6 text-center text-sm">
            Already have an account?{" "}
            <Link href="/login" className="text-primary font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
