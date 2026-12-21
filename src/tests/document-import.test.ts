import { describe, expect, it } from "vitest";
import { DocumentImportError, parseDocumentImport } from "@/lib/import/document-import";
import { MAX_IMPORT_FILE_BYTES } from "@/lib/utils/request-limits";

function importFile(name: string, text: string, type = "text/plain") {
  return new File([text], name, { type });
}

describe("document import", () => {
  it("preserves plain-text lines and paragraph breaks", async () => {
    const result = await parseDocumentImport(importFile("meeting-notes.txt", "First line\n\nSecond line\n"));

    expect(result.title).toBe("meeting-notes");
    expect(result.content).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "First line" }] },
        { type: "paragraph", content: [] },
        { type: "paragraph", content: [{ type: "text", text: "Second line" }] },
        { type: "paragraph", content: [] },
      ],
    });
  });

  it("converts supported Markdown blocks and inline formatting", async () => {
    const result = await parseDocumentImport(
      importFile(
        "guide.md",
        "# Heading\n\nA **bold** and *italic* word with `code`.\n\n- One\n- Two\n\n1. First\n2. Second\n\n> Quoted",
        "text/markdown",
      ),
    );

    expect(result.content.content?.map((node) => node.type)).toEqual([
      "heading",
      "paragraph",
      "bulletList",
      "orderedList",
      "blockquote",
    ]);
    expect(result.content.content?.[1].content).toEqual([
      { type: "text", text: "A " },
      { type: "text", text: "bold", marks: [{ type: "bold" }] },
      { type: "text", text: " and " },
      { type: "text", text: "italic", marks: [{ type: "italic" }] },
      { type: "text", text: " word with " },
      { type: "text", text: "code", marks: [{ type: "code" }] },
      { type: "text", text: "." },
    ]);
  });

  it("rejects unsupported extensions and incompatible MIME types", async () => {
    await expect(parseDocumentImport(importFile("notes.pdf", "text"))).rejects.toThrow(DocumentImportError);
    await expect(parseDocumentImport(importFile("notes.md", "text", "application/pdf"))).rejects.toThrow(
      /does not match/,
    );
  });

  it("rejects files larger than 2 MiB", async () => {
    const file = new File([new Uint8Array(MAX_IMPORT_FILE_BYTES + 1)], "large.txt", { type: "text/plain" });

    await expect(parseDocumentImport(file)).rejects.toThrow(/2 MiB or smaller/);
  });

  it("rejects empty files", async () => {
    await expect(parseDocumentImport(importFile("empty.txt", ""))).rejects.toThrow(/empty/);
  });

  it("rejects malformed UTF-8 input", async () => {
    const file = new File([new Uint8Array([0xc3, 0x28])], "malformed.txt", { type: "text/plain" });

    await expect(parseDocumentImport(file)).rejects.toThrow(/valid UTF-8/);
  });

  it("rejects converted JSON that exceeds the document API body limit", async () => {
    await expect(parseDocumentImport(importFile("large-content.txt", "x".repeat(1_048_570)))).rejects.toThrow(
      /1 MiB save limit/,
    );
  });

  it("keeps raw HTML as text instead of interpreting it", async () => {
    const result = await parseDocumentImport(importFile("safe.md", "<script>alert(1)</script>"));

    expect(result.content.content?.[0].content).toEqual([{ type: "text", text: "<script>alert(1)</script>" }]);
  });
});
