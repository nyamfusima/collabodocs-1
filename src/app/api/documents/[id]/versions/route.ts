import { AppError } from "@/lib/errors";
import { loadAccessibleDocument, resolveDocumentAccess } from "@/lib/documents/access";
import { requireUser } from "@/lib/supabase/auth";
import { canEditDocument } from "@/lib/permissions";
import { handleRouteError, jsonOk } from "@/lib/utils/api";
import { documentIdSchema } from "@/lib/validations/documents";

export async function GET(request: Request, context: RouteContext<"/api/documents/[id]/versions">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const documentId = documentIdSchema.safeParse(id);
    if (!documentId.success) throw AppError.validation("Invalid document ID");

    const document = await loadAccessibleDocument(supabase, documentId.data);
    if (!document) throw AppError.notFound("Document not found");
    const role = await resolveDocumentAccess(supabase, user.id, document);
    if (!role) throw AppError.notFound("Document not found");
    if (!canEditDocument(role)) throw AppError.forbidden("Only owners and editors can view version history");

    const { data: versions, error } = await supabase
      .from("document_versions")
      .select("id,document_id,title,author_id,author_name,created_at")
      .eq("document_id", document.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Document version list query failed", error);
      throw AppError.internal("Unable to load version history");
    }

    return jsonOk({ versions: versions ?? [], permission: role });
  } catch (error) {
    return handleRouteError(error);
  }
}
