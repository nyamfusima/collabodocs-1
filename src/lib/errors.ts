export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION_ERROR"
  | "PAYLOAD_TOO_LARGE"
  | "NOT_IMPLEMENTED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }

  static unauthorized(message = "Authentication required") {
    return new AppError("UNAUTHORIZED", 401, message);
  }

  static forbidden(message = "You do not have access to this resource") {
    return new AppError("FORBIDDEN", 403, message);
  }

  static notFound(message = "Resource not found") {
    return new AppError("NOT_FOUND", 404, message);
  }

  static conflict(message = "This resource already exists") {
    return new AppError("CONFLICT", 409, message);
  }

  static validation(message = "Invalid request", details?: unknown) {
    return new AppError("VALIDATION_ERROR", 400, message, details);
  }

  static payloadTooLarge(message = "Request body is too large") {
    return new AppError("PAYLOAD_TOO_LARGE", 413, message);
  }

  static notImplemented(message = "Not implemented yet") {
    return new AppError("NOT_IMPLEMENTED", 501, message);
  }

  static internal(message = "Something went wrong") {
    return new AppError("INTERNAL_ERROR", 500, message);
  }
}
