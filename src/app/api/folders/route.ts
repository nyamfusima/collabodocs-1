import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { createFolderSchema } from "@/lib/validations/folders";

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase
      .from("folders")
      .select("id,owner_id,name,created_at,updated_at")
      .eq("owner_id", user.id)
      .order("name", { ascending: true });
    if (error) {
      console.error("Folder list query failed", error);
      throw AppError.internal("Unable to load folders");
    }
    return jsonOk({ folders: data ?? [] });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const input = createFolderSchema.parse(await readJsonBody(request));
    const { data, error } = await supabase
      .from("folders")
      .insert({ owner_id: user.id, name: input.name })
      .select("id,owner_id,name,created_at,updated_at")
      .single();
    if (error?.code === "23505") throw AppError.conflict("You already have a folder with that name");
    if (error) {
      console.error("Folder create failed", error);
      throw AppError.internal("Unable to create folder");
    }
    return jsonOk({ folder: data }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
