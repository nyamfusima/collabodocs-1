import { beforeEach, describe, expect, it, vi } from "vitest";

// These tests mock the Supabase client. They verify route-handler behaviour (auth gate, validation,
// not-found handling) only; they do not prove that Row Level Security in a real database enforces access.
const getUser = vi.fn();
const from = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser }, from }),
}));

const validId = "3f8a1d4e-9b52-4c6a-8f0e-2d7b5a1c9e34";
const formattedContent = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Updated", marks: [{ type: "bold" }] }] }],
};
const context = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const jsonRequest = (method: string, body: unknown) =>
  new Request("http://localhost/api/documents", { method, body: JSON.stringify(body) });

function mockDocumentPatch(userId: string, ownerId: string, sharePermission?: "viewer" | "editor") {
  getUser.mockResolvedValue({ data: { user: { id: userId } }, error: null });
  const document = {
    id: validId,
    owner_id: ownerId,
    title: "Test document",
    content: { type: "doc", content: [] },
    created_at: "2026-12-21T00:00:00.000Z",
    updated_at: "2026-12-21T00:00:00.000Z",
  };
  const update = vi.fn();

  from.mockImplementation((table: string) => {
    if (table === "document_shares") {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: sharePermission ? { permission: sharePermission } : null,
                error: null,
              }),
            }),
          }),
        }),
      };
    }

    return {
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: document, error: null }),
        }),
      }),
      update: (changes: Record<string, unknown>) => {
        update(changes);
        return {
          eq: () => ({
            select: () => ({
              single: async () => ({ data: { ...document, ...changes }, error: null }),
            }),
          }),
        };
      },
    };
  });

  return { update };
}

describe("documents API handlers", () => {
  beforeEach(() => {
    getUser.mockReset();
    from.mockReset();
  });

  it("returns 401 for every method when unauthenticated", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const list = await import("@/app/api/documents/route");
    const item = await import("@/app/api/documents/[id]/route");

    const calls = [
      () => list.GET(new Request("http://localhost/api/documents")),
      () => list.POST(jsonRequest("POST", {})),
      () => item.GET(new Request("http://localhost"), context(validId)),
      () => item.PATCH(jsonRequest("PATCH", { title: "x" }), context(validId)),
      () => item.DELETE(new Request("http://localhost", { method: "DELETE" }), context(validId)),
    ];

    for (const call of calls) {
      expect((await call()).status).toBe(401);
    }
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects a malformed document id with 400 before touching the database", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const item = await import("@/app/api/documents/[id]/route");

    const response = await item.GET(new Request("http://localhost"), context("not-a-uuid"));

    expect(response.status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });

  it("returns 404 (not 403) when the document is not visible to the user", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle }) }) });
    const item = await import("@/app/api/documents/[id]/route");

    const response = await item.GET(new Request("http://localhost"), context(validId));

    expect(response.status).toBe(404);
  });

  it("rejects an invalid create body with 400", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const list = await import("@/app/api/documents/route");

    const response = await list.POST(jsonRequest("POST", { title: "   " }));

    expect(response.status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });

  it("creates an imported document using the authenticated user's ownership", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    const { parseDocumentImport } = await import("@/lib/import/document-import");
    const imported = await parseDocumentImport(new File(["Imported text"], "imported.txt", { type: "text/plain" }));
    const insert = vi.fn();
    from.mockImplementation((table: string) => {
      if (table !== "documents") throw new Error(`Unexpected table: ${table}`);
      return {
        insert: (values: Record<string, unknown>) => {
          insert(values);
          return {
            select: () => ({
              single: async () => ({
                data: {
                  id: validId,
                  ...values,
                  created_at: "2026-12-21T00:00:00.000Z",
                  updated_at: "2026-12-21T00:00:00.000Z",
                },
                error: null,
              }),
            }),
          };
        },
      };
    });
    const list = await import("@/app/api/documents/route");

    const response = await list.POST(jsonRequest("POST", imported));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data.document.id).toBe(validId);
    expect(insert).toHaveBeenCalledWith({
      owner_id: "owner-id",
      title: "imported",
      content: imported.content,
    });
  });

  it("rejects document requests larger than 1 MiB with 413", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const list = await import("@/app/api/documents/route");
    const request = new Request("http://localhost/api/documents", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "1048577" },
      body: "{}",
    });

    const response = await list.POST(request);

    expect(response.status).toBe(413);
    expect(from).not.toHaveBeenCalled();
  });

  it("enforces the body limit while streaming when Content-Length is absent", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const list = await import("@/app/api/documents/route");
    const request = new Request("http://localhost/api/documents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ padding: "x".repeat(1_048_600) }),
    });

    expect(request.headers.has("content-length")).toBe(false);
    const response = await list.POST(request);

    expect(response.status).toBe(413);
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects excessively nested JSON before schema parsing", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const list = await import("@/app/api/documents/route");
    let node: Record<string, unknown> = { type: "paragraph" };
    for (let depth = 0; depth < 120; depth += 1) {
      node = { type: "blockquote", content: [node] };
    }

    const response = await list.POST(jsonRequest("POST", { content: { type: "doc", content: [node] } }));

    expect(response.status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });

  it("denies viewers content updates", async () => {
    const { update } = mockDocumentPatch("viewer-id", "owner-id", "viewer");
    const item = await import("@/app/api/documents/[id]/route");
    const response = await item.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: formattedContent }),
      }),
      context(validId),
    );

    expect(response.status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });

  it("allows editors and owners to update formatted content", async () => {
    const item = await import("@/app/api/documents/[id]/route");
    for (const { userId, ownerId, permission } of [
      { userId: "editor-id", ownerId: "owner-id", permission: "editor" as const },
      { userId: "owner-id", ownerId: "owner-id", permission: undefined },
    ]) {
      getUser.mockReset();
      from.mockReset();
      const { update } = mockDocumentPatch(userId, ownerId, permission);
      const response = await item.PATCH(
        new Request("http://localhost", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ content: formattedContent }),
        }),
        context(validId),
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data.document.content).toEqual(formattedContent);
      expect(update).toHaveBeenCalledWith({ content: formattedContent });
    }
  });

  it("rejects malformed content before issuing a database update", async () => {
    const { update } = mockDocumentPatch("owner-id", "owner-id");
    const item = await import("@/app/api/documents/[id]/route");
    const response = await item.PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: { type: "doc", content: [{ content: [] }] } }),
      }),
      context(validId),
    );

    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("lists owned and shared documents with access and owner identity, without content", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "viewer-id" } }, error: null });
    const docs = [
      {
        id: "owned-doc",
        owner_id: "viewer-id",
        title: "My notes",
        created_at: "2026-12-20T00:00:00.000Z",
        updated_at: "2026-12-21T00:00:00.000Z",
        content: { type: "doc", content: [{ type: "text", text: "private" }] },
      },
      {
        id: "shared-doc",
        owner_id: "owner-id",
        title: "Team notes",
        created_at: "2026-12-20T00:00:00.000Z",
        updated_at: "2026-12-21T00:00:00.000Z",
        content: { type: "doc", content: [{ type: "text", text: "private" }] },
      },
    ];
    from.mockImplementation((table: string) => {
      if (table === "documents") return { select: () => ({ order: async () => ({ data: docs, error: null }) }) };
      if (table === "document_shares") {
        return {
          select: () => ({
            eq: async () => ({ data: [{ document_id: "shared-doc", permission: "viewer" }], error: null }),
          }),
        };
      }
      return {
        select: () => ({
          in: async () => ({
            data: [
              { id: "viewer-id", email: "viewer@example.com", full_name: "Viewer" },
              { id: "owner-id", email: "owner@example.com", full_name: "Owner" },
            ],
            error: null,
          }),
        }),
      };
    });
    const list = await import("@/app/api/documents/route");

    const response = await list.GET(new Request("http://localhost/api/documents"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(
      body.data.documents.map((item: { ownership_category: string; permission: string }) => [
        item.ownership_category,
        item.permission,
      ]),
    ).toEqual([
      ["owned", "owner"],
      ["shared", "viewer"],
    ]);
    expect(body.data.documents[1].owner).toEqual({
      id: "owner-id",
      email: "owner@example.com",
      full_name: "Owner",
    });
    expect(body.data.documents[1]).not.toHaveProperty("content");
  });
});
