import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const from = vi.fn();
const rpc = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser }, from, rpc }),
}));

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const documentId = uuid(1);
const commentId = uuid(2);
const parentId = uuid(3);
const folderId = uuid(4);
const notificationId = uuid(5);
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;
const json = (url: string, method: string, body?: unknown) =>
  new Request(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });

type Call = { method: string; args: unknown[] };

// Chainable, awaitable Supabase query-builder stub that records every call made on it.
function builder(result: { data?: unknown; error?: unknown; count?: number }, calls: Call[] = []) {
  const proxy: Record<string, unknown> = {};
  for (const method of [
    "select",
    "eq",
    "is",
    "order",
    "limit",
    "insert",
    "update",
    "delete",
    "in",
    "maybeSingle",
    "single",
  ]) {
    proxy[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return proxy;
    };
  }
  proxy.then = (resolve: (value: unknown) => unknown) =>
    resolve({ data: result.data ?? null, error: result.error ?? null, count: result.count });
  return proxy;
}

function signIn(id = "user-1") {
  getUser.mockResolvedValue({ data: { user: { id, email: `${id}@example.com`, user_metadata: {} } }, error: null });
}

function mockDocumentAccess(role: "owner" | "editor" | "commenter" | "viewer", extra: Record<string, Call[]> = {}) {
  const tables: Record<string, Record<string, unknown>> = {};
  from.mockImplementation((table: string) => {
    const calls: Call[] = (extra[table] ??= []);
    if (table === "documents") {
      return builder(
        { data: { id: documentId, owner_id: role === "owner" ? "user-1" : "owner-1", title: "Doc", content: {} } },
        calls,
      );
    }
    if (table === "document_shares") return builder({ data: { permission: role } }, calls);
    return (tables[table] ??= builder({ data: null }, calls));
  });
}

describe("comment authorization and replies", () => {
  beforeEach(() => {
    getUser.mockReset();
    from.mockReset();
    rpc.mockReset();
    signIn();
  });

  it("rejects replies to replies so threads stay one level deep", async () => {
    mockDocumentAccess("commenter");
    const base = from.getMockImplementation()!;
    from.mockImplementation((table: string) =>
      table === "document_comments" ? builder({ data: { id: parentId, parent_id: commentId } }) : base(table),
    );
    const route = await import("@/app/api/documents/[id]/comments/route");

    const response = await route.POST(
      json(`http://localhost/api/documents/${documentId}/comments`, "POST", { body: "nested", parentId }),
      ctx({ id: documentId }),
    );
    expect(response.status).toBe(400);
  });

  it("lets a commenter reply to a top-level comment in the same document", async () => {
    const inserts: Call[] = [];
    mockDocumentAccess("commenter");
    const base = from.getMockImplementation()!;
    from.mockImplementation((table: string) => {
      if (table !== "document_comments") return base(table);
      return {
        select: () => builder({ data: { id: parentId, parent_id: null } }),
        insert: (values: unknown) => {
          inserts.push({ method: "insert", args: [values] });
          return builder({ data: { id: commentId, parent_id: parentId, body: "reply" } });
        },
      };
    });
    const route = await import("@/app/api/documents/[id]/comments/route");

    const response = await route.POST(
      json(`http://localhost/api/documents/${documentId}/comments`, "POST", { body: "reply", parentId }),
      ctx({ id: documentId }),
    );
    expect(response.status).toBe(201);
    expect(inserts[0].args[0]).toMatchObject({ document_id: documentId, parent_id: parentId, body: "reply" });
  });

  it("denies viewers deletion of comments they did not write", async () => {
    mockDocumentAccess("viewer");
    const base = from.getMockImplementation()!;
    from.mockImplementation((table: string) =>
      table === "document_comments" ? builder({ data: { id: commentId, author_id: "someone-else" } }) : base(table),
    );
    const route = await import("@/app/api/documents/[id]/comments/[commentId]/route");

    const response = await route.DELETE(
      json(`http://localhost/api/documents/${documentId}/comments/${commentId}`, "DELETE"),
      ctx({ id: documentId, commentId }),
    );
    expect(response.status).toBe(403);
  });

  it("lets the document owner moderate any comment", async () => {
    mockDocumentAccess("owner");
    const base = from.getMockImplementation()!;
    from.mockImplementation((table: string) =>
      table === "document_comments" ? builder({ data: { id: commentId, author_id: "someone-else" } }) : base(table),
    );
    const route = await import("@/app/api/documents/[id]/comments/[commentId]/route");

    const response = await route.DELETE(
      json(`http://localhost/api/documents/${documentId}/comments/${commentId}`, "DELETE"),
      ctx({ id: documentId, commentId }),
    );
    expect(response.status).toBe(200);
  });
});

describe("notifications API isolation", () => {
  beforeEach(() => {
    getUser.mockReset();
    from.mockReset();
    signIn("recipient-1");
  });

  it("requires authentication", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "no session" } });
    const route = await import("@/app/api/notifications/route");
    expect((await route.GET()).status).toBe(401);
  });

  it("only queries the caller's own notifications and reports the unread count", async () => {
    const calls: Call[] = [];
    from.mockImplementation(() =>
      builder({ data: [{ id: notificationId, title: "Hello", read_at: null }], count: 3 }, calls),
    );
    const route = await import("@/app/api/notifications/route");

    const result = await (await route.GET()).json();
    expect(result.data.unread_count).toBe(3);
    const recipientFilters = calls.filter((call) => call.method === "eq" && call.args[0] === "recipient_id");
    expect(recipientFilters.length).toBeGreaterThanOrEqual(2);
    expect(recipientFilters.every((call) => call.args[1] === "recipient-1")).toBe(true);
  });

  it("marks a notification read only when it belongs to the caller", async () => {
    const calls: Call[] = [];
    from.mockImplementation(() => builder({ data: null }, calls));
    const route = await import("@/app/api/notifications/[id]/route");

    const response = await route.PATCH(
      json("http://localhost/api/notifications/x", "PATCH"),
      ctx({ id: notificationId }),
    );
    expect(response.status).toBe(200);
    expect(calls).toContainEqual({ method: "eq", args: ["recipient_id", "recipient-1"] });
    expect(calls).toContainEqual({ method: "eq", args: ["id", notificationId] });
  });

  it("marks every unread notification of the caller as read", async () => {
    const calls: Call[] = [];
    from.mockImplementation(() => builder({}, calls));
    const route = await import("@/app/api/notifications/route");

    const response = await route.PATCH();
    expect(response.status).toBe(200);
    expect(calls).toContainEqual({ method: "eq", args: ["recipient_id", "recipient-1"] });
    expect(calls).toContainEqual({ method: "is", args: ["read_at", null] });
  });
});

describe("folder ownership", () => {
  beforeEach(() => {
    getUser.mockReset();
    from.mockReset();
    rpc.mockReset();
    signIn("owner-1");
  });

  it("creates folders owned by the verified user, never by client input", async () => {
    const calls: Call[] = [];
    from.mockImplementation(() => builder({ data: { id: folderId, name: "Plans" } }, calls));
    const route = await import("@/app/api/folders/route");

    const response = await route.POST(
      json("http://localhost/api/folders", "POST", { name: " Plans ", owner_id: "evil" }),
    );
    expect(response.status).toBe(201);
    expect(calls.find((call) => call.method === "insert")?.args[0]).toEqual({ owner_id: "owner-1", name: "Plans" });
  });

  it("reports duplicate folder names as conflicts", async () => {
    from.mockImplementation(() => builder({ error: { code: "23505" } }));
    const route = await import("@/app/api/folders/route");
    const response = await route.POST(json("http://localhost/api/folders", "POST", { name: "Plans" }));
    expect(response.status).toBe(409);
  });

  it("scopes rename and delete to the owner and hides other users' folders", async () => {
    const calls: Call[] = [];
    from.mockImplementation(() => builder({ data: null }, calls));
    const route = await import("@/app/api/folders/[id]/route");

    const rename = await route.PATCH(
      json("http://localhost/api/folders/x", "PATCH", { name: "New" }),
      ctx({ id: folderId }),
    );
    const remove = await route.DELETE(json("http://localhost/api/folders/x", "DELETE"), ctx({ id: folderId }));
    expect(rename.status).toBe(404);
    expect(remove.status).toBe(404);
    expect(calls.filter((call) => call.method === "eq" && call.args[0] === "owner_id")).toHaveLength(2);
  });

  it("moves documents through the owner-checked database function", async () => {
    rpc.mockResolvedValue({ error: null });
    const route = await import("@/app/api/documents/[id]/folder/route");

    const ok = await route.PUT(json("http://localhost/x", "PUT", { folderId }), ctx({ id: documentId }));
    expect(ok.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("move_document_to_folder", {
      target_document_id: documentId,
      target_folder_id: folderId,
    });

    rpc.mockResolvedValue({ error: { code: "P0002" } });
    const missing = await route.PUT(json("http://localhost/x", "PUT", { folderId: null }), ctx({ id: documentId }));
    expect(missing.status).toBe(404);
  });
});

describe("search authorization", () => {
  beforeEach(() => {
    getUser.mockReset();
    rpc.mockReset();
    signIn("user-1");
  });

  it("rejects blank queries without calling the database", async () => {
    const route = await import("@/app/api/search/route");
    const response = await route.GET(new Request("http://localhost/api/search?q=%20%20"));
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("uses the user-scoped RLS function and hides folder ids of documents owned by others", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          id: documentId,
          owner_id: "user-1",
          title: "Mine",
          snippet: null,
          updated_at: "2026-01-01",
          folder_id: folderId,
        },
        {
          id: uuid(9),
          owner_id: "owner-2",
          title: "Shared",
          snippet: "match",
          updated_at: "2026-01-01",
          folder_id: folderId,
        },
      ],
      error: null,
    });
    const route = await import("@/app/api/search/route");

    const response = await route.GET(new Request("http://localhost/api/search?q=plan"));
    const { results } = (await response.json()).data;
    expect(rpc).toHaveBeenCalledWith("search_documents", {
      search_query: "plan",
      result_limit: 20,
      ownership_filter: "all",
    });
    expect(results[0]).toMatchObject({ owned: true, folder_id: folderId });
    expect(results[1]).toMatchObject({ owned: false, folder_id: null, snippet: "match" });
  });

  it("applies ownership filters inside the search RPC and rejects unknown filters", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const route = await import("@/app/api/search/route");

    const response = await route.GET(new Request("http://localhost/api/search?q=plan&filter=owned"));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("search_documents", {
      search_query: "plan",
      result_limit: 20,
      ownership_filter: "owned",
    });

    const invalid = await route.GET(new Request("http://localhost/api/search?q=plan&filter=unknown"));
    expect(invalid.status).toBe(400);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe("document creation from templates", () => {
  beforeEach(() => {
    getUser.mockReset();
    from.mockReset();
    rpc.mockReset();
    signIn("owner-1");
  });

  it("creates an editable document from a template owned by the caller", async () => {
    const calls: Call[] = [];
    from.mockImplementation(() => builder({ data: { id: documentId } }, calls));
    const route = await import("@/app/api/documents/route");

    const response = await route.POST(
      json("http://localhost/api/documents", "POST", { template: "meeting-notes", title: "Meeting notes" }),
    );
    expect(response.status).toBe(201);
    const inserted = calls.find((call) => call.method === "insert")?.args[0] as {
      owner_id: string;
      content: { type: string; content: { type: string }[] };
    };
    expect(inserted.owner_id).toBe("owner-1");
    expect(inserted.content.type).toBe("doc");
    expect(inserted.content.content[0].type).toBe("heading");
  });

  it("rejects unknown templates", async () => {
    const route = await import("@/app/api/documents/route");
    const response = await route.POST(json("http://localhost/api/documents", "POST", { template: "nope" }));
    expect(response.status).toBe(400);
  });
});
