import { z } from "zod";

export const folderNameSchema = z.string().trim().min(1, "Folder name is required").max(80, "Folder name is too long");

export const createFolderSchema = z.object({ name: folderNameSchema });
export const renameFolderSchema = z.object({ name: folderNameSchema });
export const moveDocumentSchema = z.object({ folderId: z.uuid().nullable() });

export const searchQuerySchema = z.string().trim().min(1).max(100);
