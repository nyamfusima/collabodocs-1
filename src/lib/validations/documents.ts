import { z } from "zod";

export const documentIdSchema = z.uuid();

export const titleSchema = z.string().trim().min(1, "Title is required").max(255);

const contentSchema = z.looseObject({
  type: z.literal("doc"),
  content: z.array(z.unknown()).optional(),
});

// owner_id is deliberately absent: ownership always comes from the verified session.
export const createDocumentSchema = z.object({
  title: titleSchema.default("Untitled document"),
  content: contentSchema.optional(),
});

export const updateDocumentSchema = z
  .object({
    title: titleSchema.optional(),
    content: contentSchema.optional(),
  })
  .refine((value) => value.title !== undefined || value.content !== undefined, {
    message: "Provide a title or content to update",
  });

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;
