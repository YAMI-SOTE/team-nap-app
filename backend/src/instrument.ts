import * as Sentry from "@sentry/node";

import { env } from "./config/env.js";

/**
 * Sentry error tracking + performance tracing.
 *
 * Must load before anything else so OpenTelemetry can patch `http`,
 * Express and Prisma. It is preloaded with `node --import`
 * (see `start` / `dev` in package.json); importing it from server.ts
 * would be too late under ESM.
 *
 * A no-op unless `SENTRY_DSN` is set, so local dev and tests never send
 * anything.
 *
 * - Errors: `expressIntegration()` (on by default) reports 5xx / unknown
 *   errors from routes; 4xx `HttpError`s are skipped. Uncaught exceptions
 *   and unhandled rejections (e.g. in background jobs) are reported too.
 * - Traces: `SENTRY_TRACES_SAMPLE_RATE` of requests get a trace with
 *   http / Express / Prisma spans. Health checks are never traced so
 *   uptime pings don't use up the quota.
 */
if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    release: env.SENTRY_RELEASE,
    // Collect as little as possible: no bodies (passwords, nap notes),
    // no cookies / query strings (tokens), no auth headers, no user IP.
    dataCollection: {
      userInfo: false,
      cookies: false,
      urlQueryParams: false,
      httpBodies: [],
      httpHeaders: {
        request: { allow: ["user-agent", "content-type", "content-length"] },
        response: false,
      },
    },
    tracesSampler: ({ name, normalizedRequest, inheritOrSampleWith }) => {
      // The http server span is sampled before Express names it, so the
      // name may be just "GET" — check the request URL too.
      const url = normalizedRequest?.url ?? name;
      return url.includes("/api/v1/health")
        ? 0
        : inheritOrSampleWith(env.SENTRY_TRACES_SAMPLE_RATE);
    },
  });
}
