import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { handleRouteError, jsonOk } from "@/lib/utils/api";
import { searchQuerySchema } from "@/lib/validations/folders";
import type { SearchResult } from "@/types";

// Runs a SECURITY INVOKER function, so document RLS decides which rows can ever be matched.
export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const parsed = searchQuerySchema.safeParse(searchParams.get("q") ?? "");
    if (!parsed.success) throw AppError.validation("Search query must be between 1 and 100 characters");
    const filter = searchParams.get("filter") ?? "all";
    if (!["all", "owned", "shared"].includes(filter)) throw AppError.validation("Invalid ownership filter");

    const { data, error } = await supabase.rpc("search_documents", {
      search_query: parsed.data,
      result_limit: 20,
      ownership_filter: filter,
    });
    if (error) {
      console.error("Document search failed", error);
      throw AppError.internal("Unable to search documents");
    }

    type SearchRow = {
      id: string;
      owner_id: string;
      title: string;
      snippet: string | null;
      updated_at: string;
      folder_id: string | null;
    };
    const results: SearchResult[] = ((data ?? []) as SearchRow[]).map((row) => ({
      id: row.id,
      title: row.title,
      snippet: row.snippet,
      updated_at: row.updated_at,
      owned: row.owner_id === user.id,
      folder_id: row.owner_id === user.id ? row.folder_id : null,
    }));
    return jsonOk({ results });
  } catch (error) {
    return handleRouteError(error);
  }
}
