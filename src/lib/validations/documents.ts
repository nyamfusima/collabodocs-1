import { z } from "zod";
import { TEMPLATE_IDS } from "@/lib/templates";
import type { DocumentNode } from "@/types";

export const documentIdSchema = z.uuid();

export const titleSchema = z.string().trim().min(1, "Title is required").max(255);

export const MAX_DOCUMENT_NODES = 20_000;
const MAX_DOCUMENT_DEPTH = 100;

const tiptapMarkSchema = z.looseObject({
  type: z.string().min(1).max(100),
  attrs: z.record(z.string(), z.json()).optional(),
});

const tiptapNodeSchema: z.ZodType<DocumentNode> = z.lazy(() =>
  z.looseObject({
    type: z.string().min(1).max(100),
    attrs: z.record(z.string(), z.json()).optional(),
    content: z.array(tiptapNodeSchema).max(MAX_DOCUMENT_NODES).optional(),
    marks: z.array(tiptapMarkSchema).max(100).optional(),
    text: z.string().optional(),
  }),
);

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateNodeTree(
  value: unknown,
  path: (string | number)[],
  depth: number,
  state: { count: number },
  ctx: z.RefinementCtx,
) {
  if (!isJsonObject(value) || typeof value.type !== "string" || value.type.length === 0) {
    ctx.addIssue({ code: "custom", path, message: "Each document node must have a type" });
    return;
  }

  state.count += 1;
  if (state.count > MAX_DOCUMENT_NODES) {
    ctx.addIssue({ code: "custom", path, message: "Document contains too many nodes" });
    return;
  }
  if (depth > MAX_DOCUMENT_DEPTH) {
    ctx.addIssue({ code: "custom", path, message: "Document nesting is too deep" });
    return;
  }

  if (value.content !== undefined) {
    if (!Array.isArray(value.content)) {
      ctx.addIssue({ code: "custom", path: [...path, "content"], message: "Node content must be an array" });
    } else {
      value.content.forEach((child, index) =>
        validateNodeTree(child, [...path, "content", index], depth + 1, state, ctx),
      );
    }
  }

  if (value.marks !== undefined) {
    if (!Array.isArray(value.marks)) {
      ctx.addIssue({ code: "custom", path: [...path, "marks"], message: "Node marks must be an array" });
    } else {
      value.marks.forEach((mark, index) => {
        if (!isJsonObject(mark) || typeof mark.type !== "string" || mark.type.length === 0) {
          ctx.addIssue({ code: "custom", path: [...path, "marks", index], message: "Each mark must have a type" });
          return;
        }
        state.count += 1;
      });
    }
  }
}

export const documentContentSchema = z
  .looseObject({
    type: z.literal("doc"),
    attrs: z.record(z.string(), z.json()).optional(),
    content: z.array(tiptapNodeSchema).max(MAX_DOCUMENT_NODES).optional(),
  })
  .superRefine((document, ctx) => {
    const state = { count: 0 };
    document.content?.forEach((node, index) => validateNodeTree(node, ["content", index], 1, state, ctx));
    if (state.count > MAX_DOCUMENT_NODES) {
      ctx.addIssue({ code: "custom", path: ["content"], message: "Document contains too many nodes" });
    }
  });

// owner_id is deliberately absent: ownership always comes from the verified session.
export const createDocumentSchema = z.object({
  title: titleSchema.default("Untitled document"),
  content: documentContentSchema.optional(),
  template: z.enum(TEMPLATE_IDS).optional(),
  folderId: z.uuid().nullable().optional(),
});

export const updateDocumentSchema = z
  .object({
    title: titleSchema.optional(),
    content: documentContentSchema.optional(),
  })
  .refine((value) => value.title !== undefined || value.content !== undefined, {
    message: "Provide a title or content to update",
  });

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;
