import * as Sentry from "@sentry/node";
import type { ErrorRequestHandler } from "express";

import { HttpError } from "../lib/http-error.js";
import { step } from "../lib/api-flow.js";

/**
 * Terminal error handler. `HttpError`s become `{ error }` (plus optional
 * `details`) with their status; everything else is logged and returned
 * as a generic 500.
 *
 * 5xx errors are also sent to Sentry (a no-op when SENTRY_DSN is unset).
 * Sentry's Express integration usually reports them already; the SDK
 * de-duplicates the same error object, so this is just a safety net.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    step("error", `HttpError ${err.status}`, { message: err.message });
    if (err.status >= 500) Sentry.captureException(err);
    res.status(err.status).json({
      error: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  step("error", "unhandled", {
    message: err instanceof Error ? err.message : String(err),
  });
  Sentry.captureException(err);
  console.error(err);
  res.status(500).json({ error: "サーバーエラーが発生しました" });
};
