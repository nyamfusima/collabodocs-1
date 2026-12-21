import { describe, expect, it } from "vitest";
import {
  createDocumentSchema,
  documentContentSchema,
  documentIdSchema,
  titleSchema,
  updateDocumentSchema,
} from "@/lib/validations/documents";
import { createShareSchema } from "@/lib/validations/shares";

describe("document validation", () => {
  it("defaults the title and ignores a client-supplied owner_id", () => {
    const parsed = createDocumentSchema.parse({ owner_id: "attacker" });
    expect(parsed.title).toBe("Untitled document");
    expect(parsed).not.toHaveProperty("owner_id");
  });

  it("initializes valid empty Tiptap content when omitted", () => {
    const parsed = createDocumentSchema.parse({ title: "Project notes" });
    expect(parsed.content).toBeUndefined();
  });

  it("accepts valid Tiptap JSON and rejects invalid document roots", () => {
    expect(
      createDocumentSchema.safeParse({
        title: "Notes",
        content: { type: "doc", content: [{ type: "paragraph", content: [] }] },
      }).success,
    ).toBe(true);
    expect(createDocumentSchema.safeParse({ content: { type: "paragraph", content: [] } }).success).toBe(false);
  });

  it("rejects malformed Tiptap child nodes and invalid JSON values", () => {
    expect(documentContentSchema.safeParse({ type: "doc", content: [{ content: [] }] }).success).toBe(false);
    expect(documentContentSchema.safeParse({ type: "doc", content: [undefined] }).success).toBe(false);
  });

  it("rejects invalid document IDs", () => {
    expect(documentIdSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(documentIdSchema.safeParse("3f8a1d4e-9b52-4c6a-8f0e-2d7b5a1c9e34").success).toBe(true);
  });

  it("trims titles and enforces title limits", () => {
    expect(titleSchema.parse("  Project notes  ")).toBe("Project notes");
    expect(titleSchema.safeParse("").success).toBe(false);
    expect(titleSchema.safeParse("x".repeat(256)).success).toBe(false);
  });

  it("requires at least one field on update", () => {
    expect(updateDocumentSchema.safeParse({}).success).toBe(false);
    expect(updateDocumentSchema.safeParse({ title: "Notes" }).success).toBe(true);
  });
});

describe("share validation", () => {
  const documentId = "3f8a1d4e-9b52-4c6a-8f0e-2d7b5a1c9e34";

  it("normalizes the recipient email and rejects unknown permissions", () => {
    expect(createShareSchema.parse({ documentId, email: " Alice@Example.com ", permission: "editor" }).email).toBe(
      "alice@example.com",
    );
    expect(createShareSchema.safeParse({ documentId, email: "a@b.co", permission: "owner" }).success).toBe(false);
  });
});
