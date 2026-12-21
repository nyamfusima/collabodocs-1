import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { canCommentOnDocument, canEditDocument, canManageShares } from "@/lib/permissions";
import { DOCUMENT_TEMPLATES, getTemplate } from "@/lib/templates";
import { createDocumentSchema, documentContentSchema } from "@/lib/validations/documents";
import { createShareSchema } from "@/lib/validations/shares";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20261221140000_collaboration_expansion.sql"),
  "utf8",
);

describe("role-based permissions", () => {
  it("lets commenters comment but never edit or manage sharing", () => {
    expect(canCommentOnDocument("commenter")).toBe(true);
    expect(canEditDocument("commenter")).toBe(false);
    expect(canManageShares("commenter")).toBe(false);
  });

  it("keeps viewers read-only and owners and editors able to comment", () => {
    expect(canCommentOnDocument("viewer")).toBe(false);
    expect(canCommentOnDocument(null)).toBe(false);
    expect(canCommentOnDocument("editor")).toBe(true);
    expect(canCommentOnDocument("owner")).toBe(true);
  });

  it("accepts the commenter role when sharing", () => {
    const documentId = "3f8a1d4e-9b52-4c6a-8f0e-2d7b5a1c9e34";
    expect(createShareSchema.safeParse({ documentId, email: "a@example.com", permission: "commenter" }).success).toBe(
      true,
    );
    expect(createShareSchema.safeParse({ documentId, email: "a@example.com", permission: "admin" }).success).toBe(
      false,
    );
  });
});

describe("document templates", () => {
  it("offers blank, meeting notes, project proposal and business report templates", () => {
    expect(DOCUMENT_TEMPLATES.map((template) => template.id)).toEqual([
      "blank",
      "meeting-notes",
      "project-proposal",
      "business-report",
    ]);
  });

  it("builds valid editor content for every template and a fresh object on each call", () => {
    for (const template of DOCUMENT_TEMPLATES) {
      expect(documentContentSchema.safeParse(template.build()).success).toBe(true);
      expect(template.build()).not.toBe(template.build());
    }
    expect(getTemplate("business-report").build().content?.[0]).toMatchObject({ type: "heading" });
  });

  it("validates the template and folder on creation", () => {
    expect(createDocumentSchema.safeParse({ template: "meeting-notes" }).success).toBe(true);
    expect(createDocumentSchema.safeParse({ template: "invalid" }).success).toBe(false);
    expect(createDocumentSchema.safeParse({ folderId: "not-a-uuid" }).success).toBe(false);
  });
});

describe("collaboration migration contract", () => {
  it("is additive: it never drops tables or rewrites existing data", () => {
    expect(migration).not.toMatch(/drop table/i);
    expect(migration).not.toMatch(/\bdelete from\b/i);
    expect(migration).not.toMatch(/\btruncate\b/i);
    expect(migration).toContain("check (permission in ('viewer', 'commenter', 'editor'))");
  });

  it("restricts commenting to owners, editors and commenters at the database layer", () => {
    expect(migration).toContain("s.permission in ('commenter', 'editor')");
    expect(migration).toContain("create policy document_comments_insert_commenters");
    expect(migration).toContain("private.can_comment_on_document(document_id)");
    expect(migration).toContain(
      "foreign key (parent_id, document_id) references public.document_comments (id, document_id)",
    );
  });

  it("limits version history to owners and editors", () => {
    expect(migration).toContain("create policy document_versions_select_editors");
    expect(migration).toContain("private.has_document_share(document_id, true)");
  });

  it("isolates notifications per recipient and exposes no client insert", () => {
    expect(migration).toContain("alter table public.notifications enable row level security;");
    expect(migration).toContain("create policy notifications_select_own");
    expect(migration).toContain("grant update (read_at) on public.notifications to authenticated;");
    expect(migration).not.toMatch(/grant[^;]*insert[^;]*on public\.notifications/i);
    expect(migration).toContain("unique (recipient_id, dedupe_key)");
    expect(migration).toContain("on conflict (recipient_id, dedupe_key) do nothing");
    expect(migration).toContain("coalesce(nullif(pg_catalog.btrim(p.full_name), ''), 'Someone')");
    expect(migration).not.toContain("nullif(p.email, '')");
  });

  it("raises notifications from database triggers for shares and comments", () => {
    expect(migration).toContain("create trigger document_shares_notify");
    expect(migration).toContain("create trigger document_comments_notify");
    for (const event of ["invitation_received", "role_changed", "access_revoked", "comment_created", "comment_reply"]) {
      expect(migration).toContain(`'${event}'`);
    }
  });

  it("protects folders with owner-only RLS and preserves documents on delete", () => {
    expect(migration).toContain("alter table public.folders enable row level security;");
    expect(migration).toContain("folder_id uuid references public.folders (id) on delete set null");
    expect(migration).toContain("create function public.move_document_to_folder");
    expect(migration).not.toContain("grant update (folder_id)");
  });

  it("runs search as security invoker so document RLS applies", () => {
    expect(migration).toContain("create function public.search_documents");
    expect(migration).toContain("security invoker");
    expect(migration).not.toMatch(/search_documents[\s\S]{0,400}security definer/);
    expect(migration).toContain("least(greatest(coalesce(result_limit, 20), 1), 50)");
  });
});
