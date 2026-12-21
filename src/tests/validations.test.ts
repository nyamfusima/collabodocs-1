import { describe, expect, it } from "vitest";
import { createDocumentSchema, updateDocumentSchema } from "@/lib/validations/documents";
import { createShareSchema } from "@/lib/validations/shares";

describe("document validation", () => {
  it("defaults the title and ignores a client-supplied owner_id", () => {
    const parsed = createDocumentSchema.parse({ owner_id: "attacker" });
    expect(parsed.title).toBe("Untitled document");
    expect(parsed).not.toHaveProperty("owner_id");
  });

  it("requires at least one field on update", () => {
    expect(updateDocumentSchema.safeParse({}).success).toBe(false);
    expect(updateDocumentSchema.safeParse({ title: "Notes" }).success).toBe(true);
  });
});

describe("share validation", () => {
  const documentId = "3f8a1d4e-9b52-4c6a-8f0e-2d7b5a1c9e34";

  it("normalizes the recipient email and rejects unknown permissions", () => {
    expect(createShareSchema.parse({ documentId, email: "Alice@Example.com", permission: "editor" }).email).toBe(
      "alice@example.com",
    );
    expect(createShareSchema.safeParse({ documentId, email: "a@b.co", permission: "owner" }).success).toBe(false);
  });
});
