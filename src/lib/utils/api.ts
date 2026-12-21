import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { EnvValidationError } from "@/lib/env";
import type { ApiErrorBody } from "@/types";

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function jsonError(code: ApiErrorBody["error"]["code"], message: string, status: number, details?: unknown) {
  const body: ApiErrorBody = { error: { code, message, ...(details !== undefined && { details }) } };
  return NextResponse.json(body, { status });
}

// Single place where route-handler errors become HTTP responses. Never leaks internal error messages.
export function handleRouteError(error: unknown) {
  if (error instanceof AppError) {
    return jsonError(error.code, error.message, error.status, error.details);
  }
  if (error instanceof ZodError) {
    return jsonError("VALIDATION_ERROR", "Invalid request", 400, error.issues);
  }
  if (error instanceof EnvValidationError) {
    console.error(error.message);
    return jsonError("INTERNAL_ERROR", "Server is not configured correctly", 500);
  }
  console.error("Unhandled route error", error);
  return jsonError("INTERNAL_ERROR", "Something went wrong", 500);
}
