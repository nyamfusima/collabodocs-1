import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/layout/forgot-password-form";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Reset password" };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const params = await searchParams;

  return <ForgotPasswordForm configured={isSupabaseConfigured()} expired={params.expired === "1"} />;
}
