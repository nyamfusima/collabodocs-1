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
const context = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const jsonRequest = (method: string, body: unknown) =>
  new Request("http://localhost/api/documents", { method, body: JSON.stringify(body) });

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
});
