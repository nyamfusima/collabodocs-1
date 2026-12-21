import type { DocumentRole, SharePermission } from "@/types";

// Pure authorization rules shared by route handlers and UI. Row Level Security in the database is the
// enforcement layer; these helpers keep application behaviour and UI affordances consistent with it.
export function resolveDocumentRole(input: {
  userId: string;
  ownerId: string;
  sharePermission?: SharePermission | null;
}): DocumentRole | null {
  if (input.userId === input.ownerId) return "owner";
  return input.sharePermission ?? null;
}

export function canReadDocument(role: DocumentRole | null): boolean {
  return role !== null;
}

export function canEditDocument(role: DocumentRole | null): boolean {
  return role === "owner" || role === "editor";
}

export function canCommentOnDocument(role: DocumentRole | null): boolean {
  return role === "owner" || role === "editor" || role === "commenter";
}

export function canDeleteDocument(role: DocumentRole | null): boolean {
  return role === "owner";
}

export function canManageShares(role: DocumentRole | null): boolean {
  return role === "owner";
}
