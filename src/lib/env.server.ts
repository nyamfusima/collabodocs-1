import "server-only";
import { z } from "zod";
import { parseEnv } from "@/lib/env";

const serverEnvSchema = z.object({
  // Optional: nothing in the foundation needs it. Never prefix with NEXT_PUBLIC_.
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getServerEnv(): ServerEnv {
  return parseEnv(serverEnvSchema, {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
}
