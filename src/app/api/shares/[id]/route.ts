import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { loadCollaboratorProfile, requireDocumentOwner } from "@/lib/shares/access";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { documentIdSchema } from "@/lib/validations/documents";
import { updateShareSchema } from "@/lib/validations/shares";

async function loadShare(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], shareId: string) {
  const { data, error } = await supabase
    .from("document_shares")
    .select("id,document_id,shared_with_user_id,permission,created_at")
    .eq("id", shareId)
    .maybeSingle();

  if (error) {
    console.error("Collaborator query failed", error);
    throw AppError.internal();
  }
  if (!data) throw AppError.notFound("Collaborator not found");
  return data;
}

async function getOwnerContext(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  shareId: string,
) {
  const share = await loadShare(supabase, shareId);
  const document = await requireDocumentOwner(supabase, userId, share.document_id);
  return { share, document };
}

export async function PATCH(request: Request, context: RouteContext<"/api/shares/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const shareIdResult = documentIdSchema.safeParse(id);
    if (!shareIdResult.success) throw AppError.validation("Invalid collaborator ID");
    const { share } = await getOwnerContext(supabase, user.id, shareIdResult.data);
    const input = updateShareSchema.parse(await readJsonBody(request));

    if (share.permission === input.permission) {
      const profile = await loadCollaboratorProfile(supabase, share.shared_with_user_id);
      return jsonOk({
        collaborator: {
          id: share.id,
          shared_with_user_id: share.shared_with_user_id,
          email: profile?.email ?? null,
          full_name: profile?.full_name ?? null,
          permission: share.permission,
          created_at: share.created_at,
        },
      });
    }

    const { data, error } = await supabase
      .from("document_shares")
      .update({ permission: input.permission })
      .eq("id", share.id)
      .select("id,shared_with_user_id,permission,created_at")
      .maybeSingle();

    if (error) {
      console.error("Collaborator permission update failed", error);
      throw AppError.internal("Unable to update collaborator access");
    }
    if (!data) throw AppError.notFound("Collaborator not found");

    const profile = await loadCollaboratorProfile(supabase, data.shared_with_user_id);
    return jsonOk({
      collaborator: {
        id: data.id,
        shared_with_user_id: data.shared_with_user_id,
        email: profile?.email ?? null,
        full_name: profile?.full_name ?? null,
        permission: data.permission,
        created_at: data.created_at,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext<"/api/shares/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    const shareIdResult = documentIdSchema.safeParse(id);
    if (!shareIdResult.success) throw AppError.validation("Invalid collaborator ID");
    const { share } = await getOwnerContext(supabase, user.id, shareIdResult.data);

    const { data, error } = await supabase
      .from("document_shares")
      .delete()
      .eq("id", share.id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Collaborator removal failed", error);
      throw AppError.internal("Unable to remove collaborator");
    }
    if (!data) throw AppError.notFound("Collaborator not found");
    return jsonOk({ deleted: true, id: data.id });
  } catch (error) {
    return handleRouteError(error);
  }
}
