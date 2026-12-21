import { AppError } from "@/lib/errors";
import { loadAccessibleDocument, resolveDocumentAccess } from "@/lib/documents/access";
import { canEditDocument } from "@/lib/permissions";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { documentIdSchema } from "@/lib/validations/documents";
import { z } from "zod";

const restoreSchema = z.object({ versionId: z.uuid() });

async function loadVersion(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  documentId: string,
  versionId: string,
) {
  const { data: version, error } = await supabase
    .from("document_versions")
    .select("id,document_id,title,content,author_id,author_name,created_at")
    .eq("document_id", documentId)
    .eq("id", versionId)
    .maybeSingle();

  if (error) {
    console.error("Document version query failed", error);
    throw AppError.internal("Unable to load version");
  }
  if (!version) throw AppError.notFound("Version not found");
  return version;
}

async function getAccess(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], userId: string, id: string) {
  const document = await loadAccessibleDocument(supabase, id);
  if (!document) throw AppError.notFound("Document not found");
  const role = await resolveDocumentAccess(supabase, userId, document);
  if (!role) throw AppError.notFound("Document not found");
  return { document, role };
}

export async function GET(_request: Request, context: RouteContext<"/api/documents/[id]/versions/[versionId]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id, versionId } = await context.params;
    const documentId = documentIdSchema.safeParse(id);
    const parsedVersionId = documentIdSchema.safeParse(versionId);
    if (!documentId.success || !parsedVersionId.success) throw AppError.validation("Invalid version ID");

    const { document, role } = await getAccess(supabase, user.id, documentId.data);
    if (!canEditDocument(role)) throw AppError.forbidden("Only owners and editors can view version history");
    const version = await loadVersion(supabase, document.id, parsedVersionId.data);
    return jsonOk({ version });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: RouteContext<"/api/documents/[id]/versions/[versionId]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id, versionId } = await context.params;
    const documentId = documentIdSchema.safeParse(id);
    const parsedVersionId = documentIdSchema.safeParse(versionId);
    if (!documentId.success || !parsedVersionId.success) throw AppError.validation("Invalid version ID");

    const input = restoreSchema.parse(await readJsonBody(request));
    if (input.versionId !== parsedVersionId.data) throw AppError.validation("Version ID does not match the request");

    const { document, role } = await getAccess(supabase, user.id, documentId.data);
    if (!canEditDocument(role)) throw AppError.forbidden("Only owners and editors can restore a version");
    const version = await loadVersion(supabase, document.id, parsedVersionId.data);

    const { data: restored, error } = await supabase.rpc("restore_document_version", {
      target_document_id: document.id,
      target_version_id: version.id,
    });

    if (error) {
      if (error.code === "42501") throw AppError.forbidden("Only owners and editors can restore a version");
      if (error.code === "P0002") throw AppError.notFound("Document or version not found");
      console.error("Document version restore failed", error);
      throw AppError.internal("Unable to restore version");
    }

    const restoredDocument = Array.isArray(restored) ? restored[0] : restored;
    if (!restoredDocument) throw AppError.internal("Unable to restore version");
    return jsonOk({ document: { ...restoredDocument, permission: role } });
  } catch (error) {
    return handleRouteError(error);
  }
}
