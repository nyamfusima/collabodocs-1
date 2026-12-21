import { documentContentSchema } from "@/lib/validations/documents";
import { MAX_IMPORT_FILE_BYTES, MAX_JSON_BODY_BYTES } from "@/lib/utils/request-limits";
import type { DocumentContent, DocumentNode } from "@/types";

const MARKDOWN_MIME_TYPES = new Set(["text/plain", "text/markdown", "text/x-markdown", "application/x-markdown"]);

export class DocumentImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocumentImportError";
  }
}

function isMarkdownFile(name: string) {
  return /\.(md|markdown)$/i.test(name);
}

function validateFile(file: File) {
  const markdown = isMarkdownFile(file.name);
  if (!markdown && !/\.txt$/i.test(file.name)) {
    throw new DocumentImportError("Choose a .txt, .md, or .markdown file.");
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new DocumentImportError("Files must be 2 MiB or smaller.");
  }
  if (file.size === 0) {
    throw new DocumentImportError("The selected file is empty.");
  }

  const mimeType = file.type.trim().toLowerCase();
  if (mimeType && mimeType !== "application/octet-stream") {
    const compatible = markdown ? MARKDOWN_MIME_TYPES.has(mimeType) : mimeType === "text/plain";
    if (!compatible) {
      throw new DocumentImportError("The file type does not match its filename. Choose a plain-text or Markdown file.");
    }
  }
}

function createTextNode(text: string, marks?: DocumentNode["marks"]): DocumentNode {
  return { type: "text", text, ...(marks?.length ? { marks } : {}) };
}

function canOpenDelimiter(text: string, index: number, delimiter: string) {
  const next = text[index + delimiter.length];
  if (!next || /\s/.test(next)) return false;
  if (delimiter.includes("_") && index > 0 && /[\p{L}\p{N}]/u.test(text[index - 1])) return false;
  return true;
}

function buildClosingDelimiters(text: string) {
  const positions = new Map<string, number[]>();
  const delimiters = ["**", "__", "`", "*", "_"];

  for (let index = 0; index < text.length;) {
    if (text[index] === "\\" && index + 1 < text.length && /[\\`*_]/.test(text[index + 1])) {
      index += 2;
      continue;
    }

    const delimiter = delimiters.find((candidate) => text.startsWith(candidate, index));
    if (!delimiter) {
      index += 1;
      continue;
    }

    const previous = text[index - 1];
    const next = text[index + delimiter.length];
    const validPrevious = previous && !/\s/.test(previous);
    const validNext = !delimiter.includes("_") || !next || !/[\p{L}\p{N}]/u.test(next);
    if (validPrevious && validNext) {
      const matches = positions.get(delimiter) ?? [];
      matches.push(index);
      positions.set(delimiter, matches);
    }
    index += delimiter.length;
  }

  return positions;
}

function findClosingDelimiter(positions: Map<string, number[]>, delimiter: string, start: number) {
  const matches = positions.get(delimiter);
  if (!matches) return -1;

  let low = 0;
  let high = matches.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (matches[middle] < start) low = middle + 1;
    else high = middle;
  }
  return matches[low] ?? -1;
}

function parseInline(text: string, marks: NonNullable<DocumentNode["marks"]> = [], depth = 0): DocumentNode[] {
  const nodes: DocumentNode[] = [];
  const closingDelimiters = buildClosingDelimiters(text);
  let plain = "";
  let index = 0;
  const flushPlain = () => {
    if (plain) nodes.push(createTextNode(plain, marks));
    plain = "";
  };

  while (index < text.length) {
    if (text[index] === "\\" && index + 1 < text.length && /[\\`*_]/.test(text[index + 1])) {
      plain += text[index + 1];
      index += 2;
      continue;
    }

    const delimiters = ["**", "__", "`", "*", "_"];
    const delimiter = delimiters.find((candidate) => text.startsWith(candidate, index));
    const canParse = delimiter && (delimiter === "`" || depth < 16) && canOpenDelimiter(text, index, delimiter);
    if (!canParse) {
      plain += text[index];
      index += 1;
      continue;
    }

    const closingIndex = findClosingDelimiter(closingDelimiters, delimiter, index + delimiter.length);
    if (closingIndex === -1) {
      plain += delimiter;
      index += delimiter.length;
      continue;
    }

    flushPlain();
    const inner = text.slice(index + delimiter.length, closingIndex);
    if (delimiter === "`") {
      nodes.push(createTextNode(inner, [...marks, { type: "code" }]));
    } else {
      const mark = { type: delimiter.length === 2 ? "bold" : "italic" };
      nodes.push(...parseInline(inner, [...marks, mark], depth + 1));
    }
    index = closingIndex + delimiter.length;
  }

  flushPlain();
  return nodes;
}

function createParagraph(lines: string[]): DocumentNode {
  const content: DocumentNode[] = [];
  lines.forEach((line, index) => {
    if (index > 0) content.push({ type: "hardBreak" });
    content.push(...parseInline(line));
  });
  return { type: "paragraph", content };
}

function markdownBlocks(text: string): DocumentNode[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: DocumentNode[] = [];
  const headingPattern = /^ {0,3}(#{1,3})[ \t]+(.+?)\s*#*\s*$/;
  const quotePattern = /^ {0,3}> ?(.*)$/;
  const bulletPattern = /^ {0,3}[-+*][ \t]+(.*)$/;
  const orderedPattern = /^ {0,3}(\d+)[.)][ \t]+(.*)$/;
  const isBlockStart = (line: string) =>
    headingPattern.test(line) || quotePattern.test(line) || bulletPattern.test(line) || orderedPattern.test(line);

  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const heading = headingPattern.exec(line);
    if (heading) {
      blocks.push({
        type: "heading",
        attrs: { level: heading[1].length },
        content: parseInline(heading[2]),
      });
      index += 1;
      continue;
    }

    if (quotePattern.test(line)) {
      const quotedLines: string[] = [];
      while (index < lines.length) {
        const quote = quotePattern.exec(lines[index]);
        if (!quote) break;
        quotedLines.push(quote[1]);
        index += 1;
      }
      blocks.push({ type: "blockquote", content: [createParagraph(quotedLines)] });
      continue;
    }

    const bullet = bulletPattern.exec(line);
    const ordered = orderedPattern.exec(line);
    if (bullet || ordered) {
      const isOrdered = Boolean(ordered);
      const items: DocumentNode[] = [];
      const start = ordered ? Number(ordered[1]) : 1;
      while (index < lines.length) {
        const match = isOrdered ? orderedPattern.exec(lines[index]) : bulletPattern.exec(lines[index]);
        if (!match) break;
        items.push({ type: "listItem", content: [createParagraph([match[isOrdered ? 2 : 1]])] });
        index += 1;
      }
      blocks.push({
        type: isOrdered ? "orderedList" : "bulletList",
        ...(isOrdered && start !== 1 ? { attrs: { start } } : {}),
        content: items,
      });
      continue;
    }

    const paragraphLines = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    blocks.push(createParagraph(paragraphLines));
  }

  return blocks;
}

function plainTextBlocks(text: string): DocumentNode[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => createParagraph([line]));
}

export async function parseDocumentImport(file: File): Promise<{ title: string; content: DocumentContent }> {
  validateFile(file);

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new DocumentImportError("The file could not be read as valid UTF-8 text.");
  }

  const markdown = isMarkdownFile(file.name);
  const content: DocumentContent = {
    type: "doc",
    content: markdown ? markdownBlocks(text) : plainTextBlocks(text),
  };
  const validatedContent = documentContentSchema.safeParse(content);
  if (!validatedContent.success) {
    throw new DocumentImportError("The file contains too much structure to import as a document.");
  }

  const title = file.name.replace(/\.(txt|md|markdown)$/i, "").trim();
  if (!title) throw new DocumentImportError("The filename must include a title.");
  if (title.length > 255) throw new DocumentImportError("The filename must be 255 characters or fewer.");

  const request = JSON.stringify({ title, content: validatedContent.data });
  if (new TextEncoder().encode(request).byteLength > MAX_JSON_BODY_BYTES) {
    throw new DocumentImportError("The converted document exceeds the 1 MiB save limit. Choose a smaller file.");
  }

  return { title, content: validatedContent.data };
}
