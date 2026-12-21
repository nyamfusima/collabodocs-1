import { AppError } from "@/lib/errors";
import { canDeleteDocument, canEditDocument } from "@/lib/permissions";
import { loadAccessibleDocument, resolveDocumentAccess } from "@/lib/documents/access";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { documentIdSchema, updateDocumentSchema } from "@/lib/validations/documents";
import type { DocumentDetail } from "@/types";

function parseDocumentId(value: string) {
  const result = documentIdSchema.safeParse(value);
  if (!result.success) throw AppError.validation("Invalid document ID");
  return result.data;
}

export async function GET(_request: Request, context: RouteContext<"/api/documents/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const documentId = parseDocumentId(id);
    const document = await loadAccessibleDocument(supabase, documentId);
    if (!document) throw AppError.notFound("Document not found");

    const role = await resolveDocumentAccess(supabase, user.id, document);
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

    const role = await resolveDocumentAccess(supabase, user.id, document);
    if (!role) throw AppError.notFound("Document not found");
    if (!canEditDocument(role)) throw AppError.forbidden();

    const input = updateDocumentSchema.parse(await readJsonBody(request));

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

    const role = await resolveDocumentAccess(supabase, user.id, document);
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
