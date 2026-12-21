import { AppShell } from "@/components/layout/app-shell";
import { isSupabaseConfigured } from "@/lib/env";
import { requireUser } from "@/lib/supabase/auth";

export default async function WorkspaceLayout({ children }: LayoutProps<"/">) {
  let profile: { email: string | null } | null = null;

  if (isSupabaseConfigured()) {
    try {
      const { user } = await requireUser();
      profile = { email: user.email ?? null };
    } catch {
      // The proxy handles redirects. Keep rendering resilient if auth state changes mid-request.
    }
  }

  return <AppShell profile={profile}>{children}</AppShell>;
}
