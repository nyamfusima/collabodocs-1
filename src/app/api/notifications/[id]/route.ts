import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk } from "@/lib/utils/api";
import { documentIdSchema } from "@/lib/validations/documents";

export async function PATCH(_request: Request, context: RouteContext<"/api/notifications/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const notificationId = documentIdSchema.safeParse(id);
    if (!notificationId.success) throw AppError.validation("Invalid notification ID");

    const { data, error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId.data)
      .eq("recipient_id", user.id)
      .is("read_at", null)
      .select("id,read_at")
      .maybeSingle();
    if (error) {
      console.error("Mark notification read failed", error);
      throw AppError.internal("Unable to update notification");
    }
    // Already-read and foreign notifications are indistinguishable from missing ones.
    return jsonOk({ id: notificationId.data, read_at: data?.read_at ?? null });
  } catch (error) {
    return handleRouteError(error);
  }
}
