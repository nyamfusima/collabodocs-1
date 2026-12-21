import { describe, expect, it } from "vitest";
import { documentToMarkdown, documentToPrintHtml, safeExportFilename } from "@/lib/export/document-export";
import type { DocumentContent } from "@/types";

const supportedContent: DocumentContent = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Overview" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "safe <text>", marks: [{ type: "bold" }] },
        { type: "text", text: " " },
        { type: "text", text: "link", marks: [{ type: "link", attrs: { href: "https://example.com/a?x=1&y=2" } }] },
        { type: "text", text: " " },
        { type: "text", text: "unsafe", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
        { type: "text", text: " " },
        { type: "text", text: "code", marks: [{ type: "code" }] },
      ],
    },
    {
      type: "bulletList",
      content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Item" }] }] }],
    },
    {
      type: "blockquote",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Quoted" }] }],
    },
  ],
};

describe("document export", () => {
  it("exports supported structure as Markdown", () => {
    expect(documentToMarkdown(supportedContent)).toBe(
      "## Overview\n\n**safe \\<text\\>** [link](<https://example.com/a?x=1&y=2>) unsafe `code`\n\n- Item\n\n> Quoted\n",
    );
  });

  it("renders printable semantic HTML and escapes document-controlled markup", () => {
    const html = documentToPrintHtml('<script>alert("x")</script>', supportedContent);

    expect(html).toContain("<h2>Overview</h2>");
    expect(html).toContain("<strong>safe &lt;text&gt;</strong>");
    expect(html).toContain("<ul><li><p>Item</p></li></ul>");
    expect(html).toContain("<blockquote><p>Quoted</p></blockquote>");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert");
  });

  it.each([
    ["../draft:one?", "-draft-one-.md"],
    ["CON", "document.pdf"],
    ["CON.notes", "document.md"],
    ["COM1.txt", "document.pdf"],
    ["   ", "document.md"],
    ["Notes.  ", "Notes.md"],
  ])("creates a safe export filename for %s", (title, expected) => {
    const extension = expected.endsWith(".pdf") ? "pdf" : "md";
    expect(safeExportFilename(title, extension)).toBe(expected);
  });
});
