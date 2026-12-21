import { describe, expect, it } from "vitest";
import {
  canDeleteDocument,
  canEditDocument,
  canManageShares,
  canReadDocument,
  resolveDocumentRole,
} from "@/lib/permissions";

describe("resolveDocumentRole", () => {
  it("returns owner when the user owns the document, even if a share row exists", () => {
    expect(resolveDocumentRole({ userId: "u1", ownerId: "u1", sharePermission: "viewer" })).toBe("owner");
  });

  it("returns the share permission for other users", () => {
    expect(resolveDocumentRole({ userId: "u2", ownerId: "u1", sharePermission: "editor" })).toBe("editor");
  });

  it("returns null when there is no ownership or share", () => {
    expect(resolveDocumentRole({ userId: "u2", ownerId: "u1" })).toBeNull();
  });
});

describe("permission checks", () => {
  it("lets every role read but not anonymous users", () => {
    expect(["owner", "editor", "viewer"].every((r) => canReadDocument(r as "owner"))).toBe(true);
    expect(canReadDocument(null)).toBe(false);
  });

  it("prevents viewers from editing", () => {
    expect(canEditDocument("viewer")).toBe(false);
    expect(canEditDocument("editor")).toBe(true);
    expect(canEditDocument("owner")).toBe(true);
  });

  it("restricts deleting and sharing to owners", () => {
    expect(canDeleteDocument("editor")).toBe(false);
    expect(canDeleteDocument("viewer")).toBe(false);
    expect(canManageShares("editor")).toBe(false);
    expect(canManageShares("owner")).toBe(true);
  });

  it("does not grant update access to viewers", () => {
    expect(canEditDocument("viewer")).toBe(false);
    expect(canEditDocument(null)).toBe(false);
  });
});
