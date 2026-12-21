import { z } from "zod";

export const documentCommentSchema = z.object({
  body: z.string().trim().min(1, "Comment cannot be empty.").max(4000, "Comments must be 4,000 characters or fewer."),
  parentId: z.uuid().optional(),
});

export const updateCommentSchema = z.object({
  resolved: z.boolean(),
});
