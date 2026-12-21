import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { createDocumentSchema } from "@/lib/validations/documents";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import type { DocumentListItem } from "@/types";

type DocumentListEntry = Omit<DocumentListItem, "owner">;

function escapeIlike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() ?? "";
    const filter = searchParams.get("filter") ?? "all";

    if (!["all", "owned", "shared"].includes(filter)) {
      throw AppError.validation("Invalid ownership filter", { filter: ["all", "owned", "shared"] });
    }

    let query = supabase
      .from("documents")
      .select("id,owner_id,title,created_at,updated_at")
      .order("updated_at", { ascending: false });

    if (search) {
      query = query.ilike("title", `%${escapeIlike(search)}%`);
    }

    const { data: documents, error: documentsError } = await query;
    if (documentsError) {
      console.error("Document list query failed", documentsError);
      throw AppError.internal();
    }

    const { data: shares, error: sharesError } = await supabase
      .from("document_shares")
      .select("document_id,permission")
      .eq("shared_with_user_id", user.id);
    if (sharesError) {
      console.error("Document share query failed", sharesError);
      throw AppError.internal();
    }

    const shareMap = new Map(
      (shares ?? []).map((share) => [share.document_id, share.permission as "viewer" | "editor"]),
    );

    const filteredItems: DocumentListEntry[] = (documents ?? [])
      .map((document) => {
        const owned = document.owner_id === user.id;
        const permission = owned ? "owner" : shareMap.get(document.id);
        if (!permission) return null;

        const ownershipCategory = owned ? "owned" : "shared";
        if (filter === "owned" && !owned) return null;
        if (filter === "shared" && owned) return null;

        return {
          id: document.id,
          owner_id: document.owner_id,
          title: document.title,
          created_at: document.created_at,
          updated_at: document.updated_at,
          ownership_category: ownershipCategory,
          permission,
        };
      })
      .filter((document): document is DocumentListEntry => document !== null);

    const ownerIds = [...new Set(filteredItems.map((document) => document.owner_id))];
    const ownerProfiles = ownerIds.length
      ? await supabase.from("profiles").select("id,email,full_name").in("id", ownerIds)
      : { data: [], error: null };
    if (ownerProfiles.error) {
      console.error("Document owner profile query failed", ownerProfiles.error);
      throw AppError.internal("Unable to load document owners");
    }

    const profilesById = new Map((ownerProfiles.data ?? []).map((profile) => [profile.id, profile]));
    const items: DocumentListItem[] = filteredItems.map((document) => ({
      ...document,
      owner: profilesById.get(document.owner_id) ?? null,
    }));

    return jsonOk({ documents: items });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const input = createDocumentSchema.parse(await readJsonBody(request));
    const content = input.content ?? { type: "doc", content: [] };

    const { data, error } = await supabase
      .from("documents")
      .insert({
        owner_id: user.id,
        title: input.title,
        content,
      })
      .select("id,owner_id,title,content,created_at,updated_at")
      .single();

    if (error) {
      console.error("Document create failed", error);
      throw AppError.internal("Unable to create document");
    }

    return jsonOk({ document: { ...data, permission: "owner" as const } }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
