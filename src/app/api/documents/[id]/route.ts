import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { canDeleteDocument, canEditDocument, resolveDocumentRole } from "@/lib/permissions";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk } from "@/lib/utils/api";
import { documentIdSchema, updateDocumentSchema } from "@/lib/validations/documents";
import type { DocumentDetail } from "@/types";

function parseDocumentId(value: string) {
  const result = documentIdSchema.safeParse(value);
  if (!result.success) throw AppError.validation("Invalid document ID");
  return result.data;
}

async function loadAccessibleDocument(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], id: string) {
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

async function resolveAccess(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  document: { id: string; owner_id: string },
) {
  let sharePermission: "viewer" | "editor" | null = null;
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
    sharePermission = (share?.permission as "viewer" | "editor" | undefined) ?? null;
  }

  return resolveDocumentRole({
    userId,
    ownerId: document.owner_id,
    sharePermission,
  });
}

export async function GET(_request: Request, context: RouteContext<"/api/documents/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const documentId = parseDocumentId(id);
    const document = await loadAccessibleDocument(supabase, documentId);
    if (!document) throw AppError.notFound("Document not found");

    const role = await resolveAccess(supabase, user.id, document);
    if (!role) throw AppError.notFound("Document not found");

    const detail: DocumentDetail = { ...document, permission: role };
    return jsonOk({ document: detail });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext<"/api/documents/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const documentId = parseDocumentId(id);
    const document = await loadAccessibleDocument(supabase, documentId);
    if (!document) throw AppError.notFound("Document not found");

    const role = await resolveAccess(supabase, user.id, document);
    if (!role) throw AppError.notFound("Document not found");
    if (!canEditDocument(role)) throw AppError.forbidden();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ZodError([]);
    }
    const input = updateDocumentSchema.parse(body);

    const { data, error } = await supabase
      .from("documents")
      .update(input)
      .eq("id", documentId)
      .select("id,owner_id,title,content,created_at,updated_at")
      .single();

    if (error) {
      console.error("Document update failed", error);
      throw AppError.internal("Unable to update document");
    }

    const detail: DocumentDetail = { ...data, permission: role };
    return jsonOk({ document: detail });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext<"/api/documents/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const documentId = parseDocumentId(id);
    const document = await loadAccessibleDocument(supabase, documentId);
    if (!document) throw AppError.notFound("Document not found");

    const role = await resolveAccess(supabase, user.id, document);
    if (!canDeleteDocument(role)) throw AppError.forbidden();

    const { error } = await supabase.from("documents").delete().eq("id", documentId);
    if (error) {
      console.error("Document delete failed", error);
      throw AppError.internal("Unable to delete document");
    }

    return jsonOk({ deleted: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
