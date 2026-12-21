import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError } from "@/lib/utils/api";

// Placeholder: sharing is implemented in a later phase. Authentication is already enforced.
export async function POST() {
  try {
    await requireUser();
    throw AppError.notImplemented();
  } catch (error) {
    return handleRouteError(error);
  }
}
