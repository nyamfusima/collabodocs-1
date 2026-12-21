import { AppError } from "@/lib/errors";
import { loadAccessibleDocument, resolveDocumentAccess } from "@/lib/documents/access";
import { canCommentOnDocument } from "@/lib/permissions";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { documentIdSchema } from "@/lib/validations/documents";
import { documentCommentSchema } from "@/lib/validations/comments";

async function getAccess(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], userId: string, id: string) {
  const document = await loadAccessibleDocument(supabase, id);
  if (!document) throw AppError.notFound("Document not found");
  const role = await resolveDocumentAccess(supabase, userId, document);
  if (!role) throw AppError.notFound("Document not found");
  return { document, role };
}

export async function GET(_request: Request, context: RouteContext<"/api/documents/[id]/comments">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const documentId = documentIdSchema.safeParse(id);
    if (!documentId.success) throw AppError.validation("Invalid document ID");

    const { document, role } = await getAccess(supabase, user.id, documentId.data);
    const { data: comments, error } = await supabase
      .from("document_comments")
      .select("id,document_id,parent_id,author_id,author_name,body,resolved_at,resolved_by,created_at")
      .eq("document_id", document.id)
      .order("created_at", { ascending: true })
      .limit(200);

    if (error) {
      console.error("Document comments query failed", error);
      throw AppError.internal("Unable to load comments");
    }

    return jsonOk({ comments: comments ?? [], permission: role, user_id: user.id });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: RouteContext<"/api/documents/[id]/comments">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const documentId = documentIdSchema.safeParse(id);
    if (!documentId.success) throw AppError.validation("Invalid document ID");

    const { document, role } = await getAccess(supabase, user.id, documentId.data);
    if (!canCommentOnDocument(role)) throw AppError.forbidden("You do not have permission to comment on this document");
    const input = documentCommentSchema.parse(await readJsonBody(request));

    if (input.parentId) {
      const { data: parent, error: parentError } = await supabase
        .from("document_comments")
        .select("id,parent_id")
        .eq("document_id", document.id)
        .eq("id", input.parentId)
        .maybeSingle();
      if (parentError) {
        console.error("Parent comment lookup failed", parentError);
        throw AppError.internal();
      }
      if (!parent) throw AppError.notFound("Comment not found");
      if (parent.parent_id) throw AppError.validation("Replies can only be added to top-level comments");
    }

    const { data: comment, error } = await supabase
      .from("document_comments")
      .insert({
        document_id: document.id,
        body: input.body,
        ...(input.parentId ? { parent_id: input.parentId } : {}),
      })
      .select("id,document_id,parent_id,author_id,author_name,body,resolved_at,resolved_by,created_at")
      .single();

    if (error) {
      console.error("Document comment create failed", error);
      throw AppError.internal("Unable to add comment");
    }

    return jsonOk({ comment }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
