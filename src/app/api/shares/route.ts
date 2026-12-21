import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/auth";
import { requireDocumentOwner } from "@/lib/shares/access";
import { handleRouteError, jsonOk, readJsonBody } from "@/lib/utils/api";
import { createShareSchema } from "@/lib/validations/shares";
import { documentIdSchema } from "@/lib/validations/documents";
import type { CollaboratorProfile, DocumentCollaborator, SharePermission } from "@/types";

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const documentIdResult = documentIdSchema.safeParse(new URL(request.url).searchParams.get("documentId"));
    if (!documentIdResult.success) throw AppError.validation("A valid documentId is required");

    const document = await requireDocumentOwner(supabase, user.id, documentIdResult.data);
    const { data: shares, error } = await supabase
      .from("document_shares")
      .select("id,shared_with_user_id,permission,created_at")
      .eq("document_id", document.id)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Collaborator list query failed", error);
      throw AppError.internal("Unable to load collaborators");
    }

    const userIds = [...new Set([user.id, ...(shares ?? []).map((share) => share.shared_with_user_id)])];
    let profiles: CollaboratorProfile[] = [];
    if (userIds.length > 0) {
      const { data, error: profilesError } = await supabase
        .from("profiles")
        .select("id,email,full_name")
        .in("id", userIds);
      if (profilesError) {
        console.error("Collaborator profile list query failed", profilesError);
        throw AppError.internal("Unable to load collaborator profiles");
      }
      profiles = data ?? [];
    }

    const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
    const owner = profileMap.get(user.id) ?? { id: user.id, email: user.email ?? "", full_name: null };
    const collaborators: DocumentCollaborator[] = (shares ?? []).map((share) => {
      const profile = profileMap.get(share.shared_with_user_id);
      return {
        id: share.id,
        shared_with_user_id: share.shared_with_user_id,
        email: profile?.email ?? null,
        full_name: profile?.full_name ?? null,
        permission: share.permission as SharePermission,
        created_at: share.created_at,
      };
    });

    return jsonOk({
      document: { id: document.id, title: document.title },
      owner,
      collaborators,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const input = createShareSchema.parse(await readJsonBody(request));
    const document = await requireDocumentOwner(supabase, user.id, input.documentId);

    const { data: recipients, error: lookupError } = await supabase.rpc("resolve_document_share_recipient", {
      target_document_id: document.id,
      target_email: input.email,
    });
    if (lookupError) {
      console.error("Share recipient lookup failed", lookupError);
      throw AppError.internal("Unable to find that account");
    }

    const recipient = recipients?.[0];
    if (!recipient) {
      throw AppError.notFound("No CollabDocs account was found for that email. Ask them to sign in and try again.");
    }
    if (recipient.recipient_id === user.id) {
      throw AppError.validation("You already own this document and cannot share it with yourself");
    }

    const { data: share, error: insertError } = await supabase
      .from("document_shares")
      .insert({
        document_id: document.id,
        shared_with_user_id: recipient.recipient_id,
        permission: input.permission,
      })
      .select("id,shared_with_user_id,permission,created_at")
      .single();

    if (insertError?.code === "23505") {
      throw AppError.conflict("This person already has access to the document");
    }
    if (insertError) {
      console.error("Collaborator insert failed", insertError);
      throw AppError.internal("Unable to add collaborator");
    }

    return jsonOk(
      {
        collaborator: {
          id: share.id,
          shared_with_user_id: share.shared_with_user_id,
          email: recipient.recipient_email,
          full_name: recipient.recipient_full_name,
          permission: share.permission,
          created_at: share.created_at,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
