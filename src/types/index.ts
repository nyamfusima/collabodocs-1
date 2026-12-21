export type SharePermission = "viewer" | "editor";

export type DocumentRole = "owner" | SharePermission;

// Tiptap/ProseMirror JSON document.
export type DocumentNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocumentNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
};

export type DocumentContent = DocumentNode & { type: "doc" };

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  created_at: string;
};

export type Document = {
  id: string;
  owner_id: string;
  title: string;
  content: DocumentContent;
  created_at: string;
  updated_at: string;
};

export type DocumentOwnershipCategory = "owned" | "shared";

export type CollaboratorProfile = Pick<Profile, "id" | "email" | "full_name">;

export type DocumentListItem = Pick<Document, "id" | "owner_id" | "title" | "created_at" | "updated_at"> & {
  ownership_category: DocumentOwnershipCategory;
  permission: "owner" | SharePermission;
  owner: CollaboratorProfile | null;
};

export type DocumentDetail = Document & {
  permission: "owner" | SharePermission;
};

export type DocumentShare = {
  id: string;
  document_id: string;
  shared_with_user_id: string;
  permission: SharePermission;
  created_at: string;
};

export type DocumentCollaborator = {
  id: string;
  shared_with_user_id: string;
  email: string | null;
  full_name: string | null;
  permission: SharePermission;
  created_at: string;
};

export type ApiErrorBody = {
  error: {
    code:
      | "UNAUTHORIZED"
      | "FORBIDDEN"
      | "NOT_FOUND"
      | "CONFLICT"
      | "VALIDATION_ERROR"
      | "PAYLOAD_TOO_LARGE"
      | "NOT_IMPLEMENTED"
      | "INTERNAL_ERROR";
    message: string;
    details?: unknown;
  };
};
