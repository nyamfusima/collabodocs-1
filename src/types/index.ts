export type SharePermission = "viewer" | "editor";

export type DocumentRole = "owner" | SharePermission;

// Tiptap/ProseMirror JSON document.
export type DocumentContent = {
  type: "doc";
  content?: unknown[];
  [key: string]: unknown;
};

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

export type DocumentListItem = Pick<Document, "id" | "owner_id" | "title" | "created_at" | "updated_at"> & {
  ownership_category: DocumentOwnershipCategory;
  permission: "owner" | SharePermission;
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

export type ApiErrorBody = {
  error: {
    code: "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "VALIDATION_ERROR" | "NOT_IMPLEMENTED" | "INTERNAL_ERROR";
    message: string;
    details?: unknown;
  };
};
