import type { Metadata } from "next";
import { LoginForm } from "@/components/layout/login-form";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/documents") ? params.next : "/dashboard";
  return (
    <LoginForm
      nextPath={next}
      configured={isSupabaseConfigured()}
      confirmationError={params.confirmation === "error"}
    />
  );
}
