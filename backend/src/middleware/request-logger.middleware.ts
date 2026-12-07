import type { RequestHandler } from "express";

import { env } from "../config/env.js";
import { log, routeKey } from "../lib/logger.js";

/**
 * One log line per request.
 * - text: `GET /api/v1/home/summary 200 4ms`
 * - json: `{"time":…,"level":"info","event":"request","method":"GET",
 *          "route":"/api/v1/home/summary","path":"/api/v1/home/summary",
 *          "status":200,"ms":4}`
 *
 * `route` has ids collapsed to `:id` so p50 / p95 can be grouped per
 * endpoint (see `scripts/latency-report.mjs`). Query strings are dropped
 * from both fields so tokens never end up in logs.
 */
export const requestLogger: RequestHandler = (req, res, next) => {
  if (env.NODE_ENV === "test") { // Works only in test
    next();
    return;
  }

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const ms =
      Math.round(Number(process.hrtime.bigint() - startedAt) / 1e5) / 10;
    const path = req.originalUrl.split("?")[0] ?? "/";
    const status = res.statusCode;
    log(
      status >= 500 ? "error" : "info",
      "request",
      { method: req.method, route: routeKey(path), path, status, ms },
      `${req.method} ${path} ${status} ${ms}ms`,
    );
  });
  next();
};
