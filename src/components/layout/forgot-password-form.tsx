"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPublicEnv } from "@/lib/env";
import { requestPasswordRecovery } from "@/lib/auth/password-recovery";
import { createClient } from "@/lib/supabase/client";

export function ForgotPasswordForm({ configured, expired = false }: { configured: boolean; expired?: boolean }) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await requestPasswordRecovery(createClient(), email, getPublicEnv().NEXT_PUBLIC_APP_URL);
      if (result.status === "invalid" || result.status === "failed") {
        setError(result.message);
        return;
      }
      setRequested(true);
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
          <h1 className="text-xl font-semibold tracking-tight">Reset your password</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Enter your account email and we’ll send password reset instructions if an account is associated with it.
          </p>

          {!configured && (
            <div
              role="alert"
              className="mt-5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              Add the public Supabase environment variables and restart the app.
            </div>
          )}
          {expired && (
            <div
              role="alert"
              className="mt-5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              This reset link is invalid or has expired. Request a new link below.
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

          {requested ? (
            <p
              role="status"
              className="mt-6 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              If an account is associated with that email, reset instructions will arrive shortly.
            </p>
          ) : (
            <form className="mt-6 space-y-4" onSubmit={submit}>
              <div className="space-y-1.5">
                <label htmlFor="recoveryEmail" className="text-sm font-medium">
                  Email
                </label>
                <Input
                  id="recoveryEmail"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={!configured || submitting}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={!configured || submitting}>
                {submitting ? "Sending instructions..." : "Send reset link"}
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
