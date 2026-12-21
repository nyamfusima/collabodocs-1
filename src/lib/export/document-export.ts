import type { DocumentContent, DocumentNode } from "@/types";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeMarkdown(value: string) {
  return value.replace(/([\\`*_{}\[\]()#+.!|<>])/g, "\\$1");
}

function textContent(node: DocumentNode): string {
  if (typeof node.text === "string") return node.text;
  return (node.content ?? []).map(textContent).join("");
}

function safeMarkdownLink(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:", "mailto:"].includes(url.protocol)) return null;
    return url.href.replace(/[<>]/g, (character) => (character === "<" ? "%3C" : "%3E"));
  } catch {
    return null;
  }
}

function inlineMarkdown(node: DocumentNode): string {
  if (node.type === "hardBreak") return "  \n";
  if (typeof node.text !== "string") return (node.content ?? []).map(inlineMarkdown).join("");

  let value = node.text;
  const marks = new Set((node.marks ?? []).map((mark) => mark.type));
  const link = node.marks?.find((mark) => mark.type === "link");
  if (marks.has("code")) {
    value = `\`${value.replace(/`/g, "\\`")}\``;
  } else {
    value = escapeMarkdown(value);
    if (marks.has("bold")) value = `**${value}**`;
    if (marks.has("italic")) value = `*${value}*`;
    if (marks.has("underline")) value = `<u>${value}</u>`;
  }
  const href = safeMarkdownLink(link?.attrs?.href);
  if (href) value = `[${value}](<${href}>)`;
  return value;
}

function listItemMarkdown(node: DocumentNode, depth: number, marker: string) {
  const blocks = node.content ?? [];
  const first = blocks[0];
  const firstContent = first ? (first.content ?? []).map(inlineMarkdown).join("") : textContent(node);
  const indent = "  ".repeat(depth);
  const nested = blocks
    .slice(1)
    .map((child) => markdownBlock(child, depth + 1))
    .filter(Boolean);
  return `${indent}${marker}${firstContent}${nested.length ? `\n${nested.join("\n")}` : ""}`;
}

function markdownBlock(node: DocumentNode, depth = 0): string {
  const children = node.content ?? [];
  switch (node.type) {
    case "paragraph":
      return children.map(inlineMarkdown).join("");
    case "heading": {
      const level = Number(node.attrs?.level);
      return `${"#".repeat(Number.isInteger(level) && level >= 1 && level <= 3 ? level : 1)} ${children
        .map(inlineMarkdown)
        .join("")}`;
    }
    case "bulletList":
      return children.map((item) => listItemMarkdown(item, depth, "- ")).join("\n");
    case "orderedList": {
      const start = Number(node.attrs?.start);
      const firstNumber = Number.isInteger(start) && start > 0 ? start : 1;
      return children.map((item, index) => listItemMarkdown(item, depth, `${firstNumber + index}. `)).join("\n");
    }
    case "blockquote":
      return children
        .map((child) => markdownBlock(child, depth))
        .join("\n")
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "codeBlock":
      return codeBlockMarkdown(textContent(node));
    case "horizontalRule":
      return "---";
    case "listItem":
      return listItemMarkdown(node, depth, "- ");
    default:
      return children.map((child) => markdownBlock(child, depth)).join("\n");
  }
}

function codeBlockMarkdown(value: string) {
  const longestTickRun = Math.max(0, ...Array.from(value.matchAll(/`+/g), (match) => match[0].length));
  const fence = "`".repeat(Math.max(3, longestTickRun + 1));
  return `${fence}\n${value}\n${fence}`;
}

export function documentToMarkdown(content: DocumentContent) {
  return (content.content ?? [])
    .map((node) => markdownBlock(node))
    .filter((block) => block.length > 0)
    .join("\n\n")
    .concat("\n");
}

function htmlInline(node: DocumentNode): string {
  if (node.type === "hardBreak") return "<br>";
  if (typeof node.text !== "string") return (node.content ?? []).map(htmlInline).join("");

  let value = escapeHtml(node.text);
  for (const mark of node.marks ?? []) {
    if (mark.type === "bold") value = `<strong>${value}</strong>`;
    else if (mark.type === "italic") value = `<em>${value}</em>`;
    else if (mark.type === "underline") value = `<u>${value}</u>`;
    else if (mark.type === "code") value = `<code>${value}</code>`;
    else if (mark.type === "link") {
      const href = mark.attrs?.href;
      if (typeof href === "string" && /^(https?:|mailto:)/i.test(href)) {
        value = `<a href="${escapeHtml(href)}">${value}</a>`;
      }
    }
  }
  return value;
}

function htmlBlock(node: DocumentNode): string {
  const children = node.content ?? [];
  const inner = children.map(htmlInline).join("");
  switch (node.type) {
    case "paragraph":
      return `<p>${inner}</p>`;
    case "heading": {
      const level = Number(node.attrs?.level);
      const safeLevel = Number.isInteger(level) && level >= 1 && level <= 3 ? level : 1;
      return `<h${safeLevel}>${inner}</h${safeLevel}>`;
    }
    case "bulletList":
      return `<ul>${children.map(htmlBlock).join("")}</ul>`;
    case "orderedList":
      return `<ol>${children.map(htmlBlock).join("")}</ol>`;
    case "listItem":
      return `<li>${children.map(htmlBlock).join("")}</li>`;
    case "blockquote":
      return `<blockquote>${children.map(htmlBlock).join("")}</blockquote>`;
    case "codeBlock":
      return `<pre><code>${escapeHtml(textContent(node))}</code></pre>`;
    case "horizontalRule":
      return "<hr>";
    default:
      return children.map(htmlBlock).join("");
  }
}

export function documentToPrintHtml(title: string, content: DocumentContent) {
  const safeTitle = escapeHtml(title);
  const body = (content.content ?? []).map(htmlBlock).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle}</title>
<style>
body{font:16px/1.6 Arial,sans-serif;color:#171717;max-width:780px;margin:40px auto;padding:0 24px}
h1,h2,h3{line-height:1.2;margin:1.5em 0 .6em}p{margin:.8em 0}blockquote{border-left:3px solid #bbb;margin:1em 0;padding-left:1em;color:#555}
pre,code{font-family:Consolas,monospace}pre{white-space:pre-wrap;background:#f4f4f4;padding:12px}
ul,ol{padding-left:2em}hr{border:0;border-top:1px solid #ccc;margin:1.5em 0}
@media print{body{margin:0 auto;padding:0 12mm}}
</style>
</head>
<body>
<h1>${safeTitle}</h1>
${body}
</body>
</html>`;
}

export function safeExportFilename(title: string, extension: "md" | "pdf") {
  let basename = title
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^\.+/, "")
    .replace(/[. ]+$/g, "")
    .trim()
    .slice(0, 120);

  if (!basename || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(basename)) basename = "document";
  return `${basename}.${extension}`;
}
