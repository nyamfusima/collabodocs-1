export type SharePermission = "viewer" | "commenter" | "editor";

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
  folder_id: string | null;
  ownership_category: DocumentOwnershipCategory;
  permission: "owner" | SharePermission;
  owner: CollaboratorProfile | null;
};

export type DocumentDetail = Document & {
  permission: "owner" | SharePermission;
};

export type DocumentVersion = {
  id: string;
  document_id: string;
  title: string;
  content: DocumentContent;
  author_id: string | null;
  author_name: string;
  created_at: string;
};

export type DocumentComment = {
  id: string;
  document_id: string;
  author_id: string | null;
  author_name: string;
  body: string;
  parent_id: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  created_at: string;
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

export type Folder = {
  id: string;
  owner_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export type NotificationEventType =
  "invitation_received" | "role_changed" | "access_revoked" | "comment_created" | "comment_reply";

export type AppNotification = {
  id: string;
  event_type: NotificationEventType;
  title: string;
  body: string;
  document_id: string | null;
  actor_id: string | null;
  read_at: string | null;
  created_at: string;
};

export type SearchResult = {
  id: string;
  title: string;
  snippet: string | null;
  updated_at: string;
  owned: boolean;
  folder_id: string | null;
};

export type TemplateId = "blank" | "meeting-notes" | "project-proposal" | "business-report";
