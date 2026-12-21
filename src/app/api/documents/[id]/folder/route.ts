import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { documentIdSchema } from "@/lib/validations/documents";
import { moveDocumentSchema } from "@/lib/validations/folders";

export async function PUT(request: Request, context: RouteContext<"/api/documents/[id]/folder">) {
  try {
    const { supabase } = await requireUser();
    const { id } = await context.params;
    const documentId = documentIdSchema.safeParse(id);
    if (!documentId.success) throw AppError.validation("Invalid document ID");
    const input = moveDocumentSchema.parse(await readJsonBody(request));

    const { error } = await supabase.rpc("move_document_to_folder", {
      target_document_id: documentId.data,
      target_folder_id: input.folderId,
    });
    if (error?.code === "P0002") throw AppError.notFound("Document or folder not found");
    if (error?.code === "42501") throw AppError.forbidden("Only the owner can organise a document");
    if (error) {
      console.error("Document move failed", error);
      throw AppError.internal("Unable to move document");
    }
    return jsonOk({ id: documentId.data, folder_id: input.folderId });
  } catch (error) {
    return handleRouteError(error);
  }
}
