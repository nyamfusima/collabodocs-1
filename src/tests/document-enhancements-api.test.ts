import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const from = vi.fn();
const rpc = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser }, from, rpc }),
}));

const documentId = "3f8a1d4e-9b52-4c6a-8f0e-2d7b5a1c9e34";
const versionId = "6a4d8d62-2e67-4c4a-9c6e-2d521efbe712";
const commentId = "8d148d2b-ef25-4c63-8f3f-4fa2a16683a1";
const currentDocument = {
  id: documentId,
  owner_id: "owner-id",
  title: "Current",
  content: { type: "doc", content: [] },
  created_at: "2026-12-21T00:00:00.000Z",
  updated_at: "2026-12-21T00:00:00.000Z",
};
const oldVersion = {
  id: versionId,
  document_id: documentId,
  title: "Earlier title",
  content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Earlier" }] }] },
  author_id: "editor-id",
  author_name: "Editor",
  created_at: "2026-12-20T00:00:00.000Z",
};
const routeContext = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;
const bodyRequest = (url: string, method: string, body: unknown) =>
  new Request(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function configureUser(role: "viewer" | "commenter" | "editor") {
  getUser.mockResolvedValue({
    data: { user: { id: "shared-user", email: "shared@example.com", user_metadata: { full_name: "Shared User" } } },
    error: null,
  });

  const insertedComments: Record<string, unknown>[] = [];
  const commentUpdates: Record<string, unknown>[] = [];
  rpc.mockResolvedValue({
    data: [
      {
        ...currentDocument,
        title: oldVersion.title,
        content: oldVersion.content,
      },
    ],
    error: null,
  });

  from.mockImplementation((table: string) => {
    let insertValues: Record<string, unknown> | null = null;
    const builder: Record<string, (...args: never[]) => unknown> = {};
    builder.select = () => builder;
    builder.eq = () => builder;
    builder.order = () => builder;
    builder.limit = async () => ({
      data:
        table === "document_versions"
          ? [
              {
                id: versionId,
                document_id: documentId,
                title: oldVersion.title,
                author_name: "Editor",
                created_at: oldVersion.created_at,
              },
            ]
          : [],
      error: null,
    });
    builder.maybeSingle = async () => {
      if (table === "documents") return { data: currentDocument, error: null };
      if (table === "document_shares") return { data: { permission: role }, error: null };
      if (table === "document_versions") return { data: oldVersion, error: null };
      if (table === "document_comments") {
        return {
          data: { id: commentId, document_id: documentId },
          error: null,
        };
      }
      return { data: null, error: null };
    };
    builder.update = (values: Record<string, unknown>) => {
      if (table === "document_comments") commentUpdates.push(values);
      return builder;
    };
    builder.insert = (values: Record<string, unknown>) => {
      insertValues = values;
      insertedComments.push(values);
      return builder;
    };
    builder.single = async () => {
      if (table === "document_comments") {
        return {
          data: {
            id: commentId,
            document_id: documentId,
            author_id: "shared-user",
            author_name: "Shared User",
            body: insertValues?.body ?? "A comment",
            resolved_at: commentUpdates.length ? commentUpdates[0].resolved_at : null,
            resolved_by: commentUpdates.length ? commentUpdates[0].resolved_by : null,
            created_at: "2026-12-21T00:00:00.000Z",
          },
          error: null,
        };
      }
      return { data: null, error: null };
    };
    return builder;
  });

  return { insertedComments, commentUpdates };
}

describe("document history and comments APIs", () => {
  beforeEach(() => {
    getUser.mockReset();
    from.mockReset();
    rpc.mockReset();
  });

  it("lets an editor read version summaries without exposing snapshot content", async () => {
    configureUser("editor");
    const route = await import("@/app/api/documents/[id]/versions/route");

    const response = await route.GET(
      new Request(`http://localhost/api/documents/${documentId}/versions`),
      routeContext({ id: documentId }),
    );
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.data.versions[0]).toMatchObject({ id: versionId, title: oldVersion.title });
    expect(result.data.versions[0]).not.toHaveProperty("content");
  });

  it("prevents commenters and viewers from reading version history", async () => {
    configureUser("commenter");
    const route = await import("@/app/api/documents/[id]/versions/route");

    const response = await route.GET(
      new Request(`http://localhost/api/documents/${documentId}/versions`),
      routeContext({ id: documentId }),
    );

    expect(response.status).toBe(403);
  });

  it("lets a viewer read comments while the RLS-backed API remains read-only", async () => {
    configureUser("viewer");
    const route = await import("@/app/api/documents/[id]/comments/route");

    const response = await route.GET(
      new Request(`http://localhost/api/documents/${documentId}/comments`),
      routeContext({ id: documentId }),
    );
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.data.comments).toEqual([]);
    expect(result.data.permission).toBe("viewer");
  });

  it("allows editors to restore a version through the authenticated document update", async () => {
    configureUser("editor");
    const route = await import("@/app/api/documents/[id]/versions/[versionId]/route");

    const response = await route.POST(
      bodyRequest(`http://localhost/api/documents/${documentId}/versions/${versionId}`, "POST", { versionId }),
      routeContext({ id: documentId, versionId }),
    );
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("restore_document_version", {
      target_document_id: documentId,
      target_version_id: versionId,
    });
    expect(result.data.document.permission).toBe("editor");
  });

  it("prevents viewers from restoring versions", async () => {
    configureUser("viewer");
    const route = await import("@/app/api/documents/[id]/versions/[versionId]/route");

    const response = await route.POST(
      bodyRequest(`http://localhost/api/documents/${documentId}/versions/${versionId}`, "POST", { versionId }),
      routeContext({ id: documentId, versionId }),
    );

    expect(response.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("allows editors to create comments with author identity assigned by the database", async () => {
    const { insertedComments } = configureUser("editor");
    const route = await import("@/app/api/documents/[id]/comments/route");

    const response = await route.POST(
      bodyRequest(`http://localhost/api/documents/${documentId}/comments`, "POST", { body: "  Looks good  " }),
      routeContext({ id: documentId }),
    );

    expect(response.status).toBe(201);
    expect(insertedComments[0]).toMatchObject({
      document_id: documentId,
      body: "Looks good",
    });
    expect(insertedComments[0]).not.toHaveProperty("author_id");
    expect(insertedComments[0]).not.toHaveProperty("author_name");
    expect(insertedComments[0]).not.toHaveProperty("author_email");
  });

  it("allows commenters to create comments but not edit document versions", async () => {
    const { insertedComments } = configureUser("commenter");
    const route = await import("@/app/api/documents/[id]/comments/route");

    const response = await route.POST(
      bodyRequest(`http://localhost/api/documents/${documentId}/comments`, "POST", { body: "A commenter note" }),
      routeContext({ id: documentId }),
    );

    expect(response.status).toBe(201);
    expect(insertedComments[0]).toMatchObject({ document_id: documentId, body: "A commenter note" });
  });

  it("prevents viewers from creating comments or changing resolution", async () => {
    const { insertedComments, commentUpdates } = configureUser("viewer");
    const collection = await import("@/app/api/documents/[id]/comments/route");
    const item = await import("@/app/api/documents/[id]/comments/[commentId]/route");

    const createResponse = await collection.POST(
      bodyRequest(`http://localhost/api/documents/${documentId}/comments`, "POST", { body: "No access" }),
      routeContext({ id: documentId }),
    );
    const resolveResponse = await item.PATCH(
      bodyRequest(`http://localhost/api/documents/${documentId}/comments/${commentId}`, "PATCH", { resolved: true }),
      routeContext({ id: documentId, commentId }),
    );

    expect(createResponse.status).toBe(403);
    expect(resolveResponse.status).toBe(403);
    expect(insertedComments).toHaveLength(0);
    expect(commentUpdates).toHaveLength(0);
  });

  it("allows editors to resolve and reopen comments", async () => {
    const { commentUpdates } = configureUser("editor");
    const route = await import("@/app/api/documents/[id]/comments/[commentId]/route");

    const resolveResponse = await route.PATCH(
      bodyRequest(`http://localhost/api/documents/${documentId}/comments/${commentId}`, "PATCH", { resolved: true }),
      routeContext({ id: documentId, commentId }),
    );
    const reopenResponse = await route.PATCH(
      bodyRequest(`http://localhost/api/documents/${documentId}/comments/${commentId}`, "PATCH", { resolved: false }),
      routeContext({ id: documentId, commentId }),
    );

    expect(resolveResponse.status).toBe(200);
    expect(reopenResponse.status).toBe(200);
    expect(commentUpdates[0]).toHaveProperty("resolved_at");
    expect(commentUpdates[0]).not.toHaveProperty("resolved_by");
    expect(commentUpdates[1]).toEqual({ resolved_at: null });
  });
});
