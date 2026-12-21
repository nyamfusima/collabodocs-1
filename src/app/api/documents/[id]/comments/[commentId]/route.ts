import { AppError } from "@/lib/errors";
import { loadAccessibleDocument, resolveDocumentAccess } from "@/lib/documents/access";
import { canCommentOnDocument } from "@/lib/permissions";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { documentIdSchema } from "@/lib/validations/documents";
import { updateCommentSchema } from "@/lib/validations/comments";

export async function PATCH(request: Request, context: RouteContext<"/api/documents/[id]/comments/[commentId]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id, commentId } = await context.params;
    const documentId = documentIdSchema.safeParse(id);
    const parsedCommentId = documentIdSchema.safeParse(commentId);
    if (!documentId.success || !parsedCommentId.success) throw AppError.validation("Invalid comment ID");

    const input = updateCommentSchema.parse(await readJsonBody(request));
    const { data: existing, error: existingError } = await supabase
      .from("document_comments")
      .select("id,document_id,parent_id")
      .eq("document_id", documentId.data)
      .eq("id", parsedCommentId.data)
      .maybeSingle();

    if (existingError) {
      console.error("Document comment lookup failed", existingError);
      throw AppError.internal();
    }
    if (!existing) throw AppError.notFound("Comment not found");

    const document = await loadAccessibleDocument(supabase, documentId.data);
    if (!document) throw AppError.notFound("Document not found");
    const role = await resolveDocumentAccess(supabase, user.id, document);
    if (!role) throw AppError.notFound("Document not found");
    if (!canCommentOnDocument(role)) throw AppError.forbidden("You do not have permission to resolve comments");
    if (existing.parent_id) throw AppError.validation("Resolve the top-level comment of a thread instead");

    const { data: comment, error } = await supabase
      .from("document_comments")
      .update({
        resolved_at: input.resolved ? new Date().toISOString() : null,
      })
      .eq("id", existing.id)
      .select("id,document_id,parent_id,author_id,author_name,body,resolved_at,resolved_by,created_at")
      .single();

    if (error) {
      console.error("Document comment update failed", error);
      throw AppError.internal("Unable to update comment");
    }

    return jsonOk({ comment });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext<"/api/documents/[id]/comments/[commentId]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id, commentId } = await context.params;
    const documentId = documentIdSchema.safeParse(id);
    const parsedCommentId = documentIdSchema.safeParse(commentId);
    if (!documentId.success || !parsedCommentId.success) throw AppError.validation("Invalid comment ID");

    const document = await loadAccessibleDocument(supabase, documentId.data);
    if (!document) throw AppError.notFound("Document not found");
    const role = await resolveDocumentAccess(supabase, user.id, document);
    if (!role) throw AppError.notFound("Document not found");

    const { data: existing, error: existingError } = await supabase
      .from("document_comments")
      .select("id,author_id")
      .eq("document_id", document.id)
      .eq("id", parsedCommentId.data)
      .maybeSingle();
    if (existingError) {
      console.error("Document comment lookup failed", existingError);
      throw AppError.internal();
    }
    if (!existing) throw AppError.notFound("Comment not found");

    // Authors delete their own comments; document owners may moderate any comment.
    if (existing.author_id !== user.id && role !== "owner") {
      throw AppError.forbidden("Only the comment author or the document owner can delete this comment");
    }

    const { data: deleted, error } = await supabase
      .from("document_comments")
      .delete()
      .eq("id", existing.id)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Document comment delete failed", error);
      throw AppError.internal("Unable to delete comment");
    }
    if (!deleted) throw AppError.notFound("Comment not found");
    return jsonOk({ deleted: true, id: deleted.id });
  } catch (error) {
    return handleRouteError(error);
  }
}
