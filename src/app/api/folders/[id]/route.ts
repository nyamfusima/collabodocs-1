import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { documentIdSchema } from "@/lib/validations/documents";
import { renameFolderSchema } from "@/lib/validations/folders";

async function parseFolderId(context: RouteContext<"/api/folders/[id]">) {
  const { id } = await context.params;
  const parsed = documentIdSchema.safeParse(id);
  if (!parsed.success) throw AppError.validation("Invalid folder ID");
  return parsed.data;
}

export async function PATCH(request: Request, context: RouteContext<"/api/folders/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const folderId = await parseFolderId(context);
    const input = renameFolderSchema.parse(await readJsonBody(request));
    const { data, error } = await supabase
      .from("folders")
      .update({ name: input.name })
      .eq("id", folderId)
      .eq("owner_id", user.id)
      .select("id,owner_id,name,created_at,updated_at")
      .maybeSingle();
    if (error?.code === "23505") throw AppError.conflict("You already have a folder with that name");
    if (error) {
      console.error("Folder rename failed", error);
      throw AppError.internal("Unable to rename folder");
    }
    if (!data) throw AppError.notFound("Folder not found");
    return jsonOk({ folder: data });
  } catch (error) {
    return handleRouteError(error);
  }
}

// Documents in the folder are preserved: the foreign key moves them back to the root.
export async function DELETE(_request: Request, context: RouteContext<"/api/folders/[id]">) {
  try {
    const { supabase, user } = await requireUser();
    const folderId = await parseFolderId(context);
    const { data, error } = await supabase
      .from("folders")
      .delete()
      .eq("id", folderId)
      .eq("owner_id", user.id)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Folder delete failed", error);
      throw AppError.internal("Unable to delete folder");
    }
    if (!data) throw AppError.notFound("Folder not found");
    return jsonOk({ deleted: true, id: data.id });
  } catch (error) {
    return handleRouteError(error);
  }
}
