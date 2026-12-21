import "server-only";
import { AppError } from "@/lib/errors";
import { resolveDocumentRole } from "@/lib/permissions";
import { requireUser } from "@/lib/supabase/auth";
import type { SharePermission } from "@/types";

type SupabaseClient = Awaited<ReturnType<typeof requireUser>>["supabase"];

export async function loadAccessibleDocument(supabase: SupabaseClient, id: string) {
  const { data: document, error } = await supabase
    .from("documents")
    .select("id,owner_id,title,content,created_at,updated_at")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Document query failed", error);
    throw AppError.internal();
  }
  return document;
}

export async function resolveDocumentAccess(
  supabase: SupabaseClient,
  userId: string,
  document: { id: string; owner_id: string },
) {
  let sharePermission: SharePermission | null = null;
  if (document.owner_id !== userId) {
    const { data: share, error } = await supabase
      .from("document_shares")
      .select("permission")
      .eq("document_id", document.id)
      .eq("shared_with_user_id", userId)
      .maybeSingle();
    if (error) {
      console.error("Document share query failed", error);
      throw AppError.internal();
    }
    sharePermission = (share?.permission as SharePermission | undefined) ?? null;
  }

  return resolveDocumentRole({
    userId,
    ownerId: document.owner_id,
    sharePermission,
  });
}
