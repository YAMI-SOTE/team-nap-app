import type { ErrorRequestHandler } from "express";

import { HttpError } from "../lib/http-error.js";
import { step } from "../lib/api-flow.js";
import { DEFAULT_LOCALE } from "../i18n/locale.js";
import { errorMessage } from "../i18n/messages.js";

/**
 * Terminal error handler. `HttpError`s become `{ error, code? }` (plus
 * optional `details`) with their status; everything else is logged and
 * returned as a generic 500. Catalogued errors are rendered in the
 * request's language (`req.locale`, from Accept-Language).
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const locale = req.locale ?? DEFAULT_LOCALE;

  if (err instanceof HttpError) {
    step("error", `HttpError ${err.status}`, { message: err.message });
    res.status(err.status).json({
      error: err.code ? errorMessage(err.code, locale) : err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  step("error", "unhandled", {
    message: err instanceof Error ? err.message : String(err),
  });
  console.error(err);
  res.status(500).json({ error: errorMessage("internal", locale), code: "internal" });
};
