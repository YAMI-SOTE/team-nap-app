import { errorMessage, type ErrorCode } from "../i18n/messages.js";

/**
 * Error type that carries an HTTP status. Throw it (or `next()` it) from
 * anywhere; `errorHandler` turns it into a `{ error, code? }` response with
 * the right status. Anything else that reaches the handler is a 500.
 *
 * Two ways to build one:
 *   - `HttpError.notFound("…")` — free-text message, sent as-is (Japanese).
 *   - `HttpError.notFound()` / `HttpError.coded(401, "invalid_credentials")`
 *     — a catalogued `code`; the handler renders it in the request's
 *     language (see src/i18n/messages.ts).
 */
export class HttpError extends Error {
  readonly status: number;
  readonly details?: unknown;
  /** Set when the message comes from the i18n catalog. */
  readonly code?: ErrorCode;

  constructor(status: number, message: string, details?: unknown, code?: ErrorCode) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
    this.code = code;
  }

  /** A catalogued error; `message` is the Japanese text (for logs). */
  static coded(status: number, code: ErrorCode, details?: unknown): HttpError {
    return new HttpError(status, errorMessage(code, "ja"), details, code);
  }

  static badRequest(message?: string, details?: unknown): HttpError {
    return message === undefined
      ? HttpError.coded(400, "bad_request", details)
      : new HttpError(400, message, details);
  }

  static unauthorized(message?: string): HttpError {
    return message === undefined
      ? HttpError.coded(401, "unauthorized")
      : new HttpError(401, message);
  }

  static forbidden(message?: string): HttpError {
    return message === undefined
      ? HttpError.coded(403, "forbidden")
      : new HttpError(403, message);
  }

  static notFound(message?: string): HttpError {
    return message === undefined
      ? HttpError.coded(404, "not_found")
      : new HttpError(404, message);
  }

  static conflict(message?: string): HttpError {
    return message === undefined
      ? HttpError.coded(409, "conflict")
      : new HttpError(409, message);
  }

  static badGateway(message?: string): HttpError {
    return message === undefined
      ? HttpError.coded(502, "bad_gateway")
      : new HttpError(502, message);
  }
}
