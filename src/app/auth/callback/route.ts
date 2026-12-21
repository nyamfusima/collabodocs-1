import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const appUrl = getPublicEnv().NEXT_PUBLIC_APP_URL;
  const isRecovery = request.nextUrl.searchParams.get("next") === "/reset-password";
  const destination = isRecovery ? "/reset-password" : "/dashboard";
  const failureDestination = isRecovery ? "/forgot-password?expired=1" : "/login?confirmation=error";
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL(failureDestination, appUrl));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.session) {
    return NextResponse.redirect(new URL(failureDestination, appUrl));
  }

  return NextResponse.redirect(new URL(destination, appUrl));
}
