import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20261221130000_saas_enhancements.sql"),
  "utf8",
);

describe("SaaS enhancements migration contract", () => {
  it("captures prior document states on changes and throttles autosave snapshots", () => {
    expect(migration).toContain("create trigger documents_capture_version");
    expect(migration).toContain("after update of title, content on public.documents");
    expect(migration).toContain("v.created_at > now() - interval '5 minutes'");
    expect(migration).toContain("old.id, old.title, old.content, actor_id, actor_name");
  });

  it("limits version reads to accessible documents and allows only authenticated restore calls", () => {
    expect(migration).toContain("create policy document_versions_select_accessible");
    expect(migration).toContain("private.is_document_owner(document_id) or private.has_document_share(document_id)");
    expect(migration).toContain(
      "revoke all on function public.restore_document_version(uuid, uuid) from public, anon, authenticated",
    );
    expect(migration).toContain(
      "grant execute on function public.restore_document_version(uuid, uuid) to authenticated",
    );
    expect(migration).toMatch(/where d\.id = target_document_id\s+for update;/);
  });

  it("assigns comment authors and resolution metadata from the authenticated database context", () => {
    expect(migration).toContain("create function private.set_document_comment_author()");
    expect(migration).toContain("new.author_id := actor_id;");
    expect(migration).toContain("create function private.set_document_comment_resolver()");
    expect(migration).toContain("new.resolved_by := auth.uid();");
    expect(migration).toContain("grant insert (document_id, body) on public.document_comments to authenticated;");
    expect(migration).toContain("grant update (resolved_at) on public.document_comments to authenticated;");
    expect(migration).not.toContain("author_email");
  });

  it("restricts presence topics to valid document IDs and enables private channel authorization", () => {
    expect(migration).toContain("create function private.can_access_document_presence(channel_topic text)");
    expect(migration).toContain("realtime.messages.extension = 'presence'");
    expect(migration).toContain("private.can_access_document_presence(realtime.topic())");
  });
});
