import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { createDocumentSchema } from "@/lib/validations/documents";
import { handleRouteError, jsonOk } from "@/lib/utils/api";
import type { DocumentListItem } from "@/types";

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

    const items: DocumentListItem[] = (documents ?? [])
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
      .filter((document): document is DocumentListItem => document !== null);

    return jsonOk({ documents: items });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ZodError([]);
    }
    const input = createDocumentSchema.parse(body);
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
