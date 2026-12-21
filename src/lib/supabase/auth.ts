import "server-only";
import { AppError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

// The only way server code should learn who the caller is. getUser() verifies the JWT with Supabase Auth
// instead of trusting the cookie contents, and no user id is ever read from the request body or query.
export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw AppError.unauthorized();
  }

  return { supabase, user };
}
