import { AppError } from "@/lib/errors";
import { canManageShares, resolveDocumentRole } from "@/lib/permissions";
import { requireUser } from "@/lib/supabase/auth";

type SupabaseClient = Awaited<ReturnType<typeof requireUser>>["supabase"];

export async function requireDocumentOwner(supabase: SupabaseClient, userId: string, documentId: string) {
  const { data: document, error } = await supabase
    .from("documents")
    .select("id,owner_id,title")
    .eq("id", documentId)
    .maybeSingle();

  if (error) {
    console.error("Document ownership query failed", error);
    throw AppError.internal();
  }
  if (!document) throw AppError.notFound("Document not found");

  const role = resolveDocumentRole({ userId, ownerId: document.owner_id });
  if (!canManageShares(role)) throw AppError.forbidden("Only the document owner can manage sharing");

  return document;
}

export async function loadCollaboratorProfile(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase.from("profiles").select("id,email,full_name").eq("id", userId).maybeSingle();

  if (error) {
    console.error("Collaborator profile query failed", error);
    throw AppError.internal();
  }
  return data;
}
