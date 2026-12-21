import { beforeEach, describe, expect, it, vi } from "vitest";

// Supabase is mocked here: these tests exercise route authorization and response handling,
// not actual PostgreSQL RLS behavior.
const getUser = vi.fn();
const from = vi.fn();
const rpc = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser }, from, rpc }),
}));

const documentId = "3f8a1d4e-9b52-4c6a-8f0e-2d7b5a1c9e34";
const shareId = "6a4d8d62-2e67-4c4a-9c6e-2d521efbe712";
const recipientId = "8d148d2b-ef25-4c63-8f3f-4fa2a16683a1";
const context = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const request = (method: string, body?: unknown) =>
  new Request("http://localhost/api/shares", {
    method,
    ...(body !== undefined && { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });

function mockDocumentQuery(ownerId: string | null, id = documentId) {
  return {
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: ownerId ? { id, owner_id: ownerId, title: "Test document" } : null,
          error: null,
        }),
      }),
    }),
  };
}

describe("sharing API", () => {
  beforeEach(() => {
    getUser.mockReset();
    from.mockReset();
    rpc.mockReset();
  });

  it("rejects unauthenticated list, add, permission update, and revoke requests", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const collection = await import("@/app/api/shares/route");
    const item = await import("@/app/api/shares/[id]/route");

    const responses = [
      await collection.GET(new Request(`http://localhost/api/shares?documentId=${documentId}`)),
      await collection.POST(request("POST", { documentId, email: "person@example.com", permission: "viewer" })),
      await item.PATCH(request("PATCH", { permission: "editor" }), context(shareId)),
      await item.DELETE(request("DELETE"), context(shareId)),
    ];

    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401]);
    expect(from).not.toHaveBeenCalled();
  });

  it("lists collaborator identity and permissions to the owner", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner-id", email: "owner@example.com" } }, error: null });
    from.mockImplementation((table: string) => {
      if (table === "documents") return mockDocumentQuery("owner-id");
      if (table === "document_shares") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [
                  {
                    id: shareId,
                    shared_with_user_id: recipientId,
                    permission: "viewer",
                    created_at: "2026-12-21T00:00:00.000Z",
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          in: async () => ({
            data: [
              { id: "owner-id", email: "owner@example.com", full_name: "Owner" },
              { id: recipientId, email: "person@example.com", full_name: "Pat" },
            ],
            error: null,
          }),
        }),
      };
    });
    const collection = await import("@/app/api/shares/route");

    const response = await collection.GET(new Request(`http://localhost/api/shares?documentId=${documentId}`));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.owner.full_name).toBe("Owner");
    expect(body.data.collaborators).toEqual([
      {
        id: shareId,
        shared_with_user_id: recipientId,
        email: "person@example.com",
        full_name: "Pat",
        permission: "viewer",
        created_at: "2026-12-21T00:00:00.000Z",
      },
    ]);
  });

  it("allows an owner to add a collaborator by normalized email", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner-id", email: "owner@example.com" } }, error: null });
    const inserted = vi.fn();
    from.mockImplementation((table: string) => {
      if (table === "documents") return mockDocumentQuery("owner-id");
      return {
        insert: (row: unknown) => {
          inserted(row);
          return {
            select: () => ({
              single: async () => ({
                data: {
                  id: shareId,
                  shared_with_user_id: recipientId,
                  permission: "viewer",
                  created_at: "2026-12-21T00:00:00.000Z",
                },
                error: null,
              }),
            }),
          };
        },
      };
    });
    rpc.mockResolvedValue({
      data: [{ recipient_id: recipientId, recipient_email: "person@example.com", recipient_full_name: "Pat" }],
      error: null,
    });
    const collection = await import("@/app/api/shares/route");

    const response = await collection.POST(
      request("POST", { documentId, email: "  Person@Example.com ", permission: "viewer" }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("resolve_document_share_recipient", {
      target_document_id: documentId,
      target_email: "person@example.com",
    });
    expect(inserted).toHaveBeenCalledWith({
      document_id: documentId,
      shared_with_user_id: recipientId,
      permission: "viewer",
    });
    expect(body.data.collaborator.email).toBe("person@example.com");
  });

  it("rejects invalid email before querying documents", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    const collection = await import("@/app/api/shares/route");

    const response = await collection.POST(
      request("POST", { documentId, email: "not-an-email", permission: "viewer" }),
    );

    expect(response.status).toBe(400);
    expect(from).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("prevents owners from sharing a document with themselves", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    from.mockImplementation((table: string) =>
      table === "documents" ? mockDocumentQuery("owner-id") : { insert: vi.fn() },
    );
    rpc.mockResolvedValue({
      data: [{ recipient_id: "owner-id", recipient_email: "owner@example.com", recipient_full_name: null }],
      error: null,
    });
    const collection = await import("@/app/api/shares/route");

    const response = await collection.POST(
      request("POST", { documentId, email: "owner@example.com", permission: "editor" }),
    );

    expect(response.status).toBe(400);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it("reports duplicate shares as a conflict", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    from.mockImplementation((table: string) =>
      table === "documents"
        ? mockDocumentQuery("owner-id")
        : {
            insert: () => ({
              select: () => ({
                single: async () => ({ data: null, error: { code: "23505" } }),
              }),
            }),
          },
    );
    rpc.mockResolvedValue({
      data: [{ recipient_id: recipientId, recipient_email: "person@example.com", recipient_full_name: null }],
      error: null,
    });
    const collection = await import("@/app/api/shares/route");

    const response = await collection.POST(
      request("POST", { documentId, email: "person@example.com", permission: "viewer" }),
    );

    expect(response.status).toBe(409);
  });

  it.each(["editor-id", "viewer-id"])("%s cannot list or add collaborators", async (userId) => {
    getUser.mockResolvedValue({ data: { user: { id: userId } }, error: null });
    from.mockImplementation((table: string) => (table === "documents" ? mockDocumentQuery("owner-id") : {}));
    const collection = await import("@/app/api/shares/route");

    const listResponse = await collection.GET(new Request(`http://localhost/api/shares?documentId=${documentId}`));
    const addResponse = await collection.POST(
      request("POST", { documentId, email: "person@example.com", permission: "viewer" }),
    );

    expect(listResponse.status).toBe(403);
    expect(addResponse.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not reveal share rows or allow role changes and revocations to editors", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "editor-id" } }, error: null });
    const update = vi.fn();
    const remove = vi.fn();
    from.mockImplementation((table: string) => {
      if (table === "document_shares") {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
          update,
          delete: remove,
        };
      }
      return mockDocumentQuery("owner-id");
    });
    const item = await import("@/app/api/shares/[id]/route");

    const updateResponse = await item.PATCH(request("PATCH", { permission: "editor" }), context(shareId));
    const deleteResponse = await item.DELETE(request("DELETE"), context(shareId));

    expect(updateResponse.status).toBe(404);
    expect(deleteResponse.status).toBe(404);
    expect(update).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("does not allow a user to share a document they cannot access", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "stranger-id" } }, error: null });
    from.mockReturnValue(mockDocumentQuery(null));
    const collection = await import("@/app/api/shares/route");

    const response = await collection.POST(
      request("POST", { documentId, email: "person@example.com", permission: "viewer" }),
    );

    expect(response.status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("lets owners change viewer access to editor", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    const changed = vi.fn();
    from.mockImplementation((table: string) => {
      if (table === "documents") return mockDocumentQuery("owner-id");
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: recipientId, email: "person@example.com", full_name: "Pat" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: shareId,
                document_id: documentId,
                shared_with_user_id: recipientId,
                permission: "viewer",
                created_at: "2026-12-21T00:00:00.000Z",
              },
              error: null,
            }),
          }),
        }),
        update: (value: unknown) => {
          changed(value);
          return {
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: shareId,
                    shared_with_user_id: recipientId,
                    permission: "editor",
                    created_at: "2026-12-21T00:00:00.000Z",
                  },
                  error: null,
                }),
              }),
            }),
          };
        },
      };
    });
    const item = await import("@/app/api/shares/[id]/route");

    const response = await item.PATCH(request("PATCH", { permission: "editor" }), context(shareId));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(changed).toHaveBeenCalledWith({ permission: "editor" });
    expect(body.data.collaborator.permission).toBe("editor");
  });

  it("lets owners revoke collaborator access", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner-id" } }, error: null });
    const removed = vi.fn();
    from.mockImplementation((table: string) => {
      if (table === "documents") return mockDocumentQuery("owner-id");
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: shareId,
                document_id: documentId,
                shared_with_user_id: recipientId,
                permission: "viewer",
                created_at: "2026-12-21T00:00:00.000Z",
              },
              error: null,
            }),
          }),
        }),
        delete: () => ({
          eq: () => ({
            select: () => ({
              maybeSingle: async () => {
                removed();
                return { data: { id: shareId }, error: null };
              },
            }),
          }),
        }),
      };
    });
    const item = await import("@/app/api/shares/[id]/route");

    const response = await item.DELETE(request("DELETE"), context(shareId));

    expect(response.status).toBe(200);
    expect(removed).toHaveBeenCalledOnce();
  });
});
