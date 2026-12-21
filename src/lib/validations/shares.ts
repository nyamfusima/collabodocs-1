import { z } from "zod";

export const sharePermissionSchema = z.enum(["viewer", "commenter", "editor"]);

export const shareEmailSchema = z
  .string()
  .trim()
  .pipe(z.email())
  .transform((value) => value.toLowerCase());

// Recipients are identified by email and resolved server-side; clients never supply a user id.
export const createShareSchema = z.object({
  documentId: z.uuid(),
  email: shareEmailSchema,
  permission: sharePermissionSchema,
});

export const updateShareSchema = z.object({
  permission: sharePermissionSchema,
});

export type CreateShareInput = z.infer<typeof createShareSchema>;
export type UpdateShareInput = z.infer<typeof updateShareSchema>;
