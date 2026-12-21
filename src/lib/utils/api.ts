import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { EnvValidationError } from "@/lib/env";
import { MAX_JSON_BODY_BYTES } from "@/lib/utils/request-limits";
import type { ApiErrorBody } from "@/types";

const MAX_JSON_DEPTH = 220;

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export async function readJsonBody(request: Request): Promise<unknown> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength && Number(declaredLength) > MAX_JSON_BODY_BYTES) {
    throw AppError.payloadTooLarge();
  }
  if (!request.body) throw AppError.validation("Invalid JSON body");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      try {
        await reader.cancel();
      } catch (error) {
        console.error("Unable to cancel oversized request body stream", error);
      }
      throw AppError.payloadTooLarge();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw AppError.validation("Invalid JSON body");
  }
  const pending = [{ value: parsed, depth: 0 }];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) continue;
    if (current.depth > MAX_JSON_DEPTH) {
      throw AppError.validation("JSON nesting is too deep");
    }
    if (typeof current.value !== "object" || current.value === null) continue;

    const children = Array.isArray(current.value) ? current.value : Object.values(current.value);
    for (const child of children) pending.push({ value: child, depth: current.depth + 1 });
  }
  return parsed;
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
