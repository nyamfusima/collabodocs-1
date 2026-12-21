import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk } from "@/lib/utils/api";

const COLUMNS = "id,event_type,title,body,document_id,actor_id,read_at,created_at";

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    const [list, unread] = await Promise.all([
      supabase
        .from("notifications")
        .select(COLUMNS)
        .eq("recipient_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", user.id)
        .is("read_at", null),
    ]);
    if (list.error || unread.error) {
      console.error("Notification query failed", list.error ?? unread.error);
      throw AppError.internal("Unable to load notifications");
    }
    return jsonOk({ notifications: list.data ?? [], unread_count: unread.count ?? 0 });
  } catch (error) {
    return handleRouteError(error);
  }
}

// Marks every unread notification of the caller as read.
export async function PATCH() {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient_id", user.id)
      .is("read_at", null);
    if (error) {
      console.error("Mark all notifications read failed", error);
      throw AppError.internal("Unable to update notifications");
    }
    return jsonOk({ unread_count: 0 });
  } catch (error) {
    return handleRouteError(error);
  }
}
