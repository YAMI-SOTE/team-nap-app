import { env } from "../config/env.js";

/**
 * Minimal structured logger.
 *
 * `LOG_FORMAT=json` (the default in production) prints one JSON object
 * per line so logs can be aggregated with `jq`, `scripts/latency-report.mjs`
 * or shipped to a log service as-is. `LOG_FORMAT=text` (the default in
 * development) keeps the short human-readable form.
 */
export type LogLevel = "info" | "warn" | "error";

export type LogFields = Record<string, unknown>;

export function log(
  level: LogLevel,
  event: string,
  fields: LogFields,
  text: string,
): void {
  const write =
    level === "error"
      ? console.error
      : level === "warn"
        ? console.warn
        : console.log;

  if (env.LOG_FORMAT === "json") {
    write(
      JSON.stringify({
        time: new Date().toISOString(),
        level,
        event,
        ...fields,
      }),
    );
    return;
  }
  write(text);
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_RE = /^\d+$/;
// Long opaque tokens (hex / base64url) — e.g. reset or invite tokens.
const TOKEN_RE = /^[A-Za-z0-9_-]{24,}$/;

/**
 * Collapse ids in a request path so latencies can be grouped per route:
 * `/api/v1/teams/members/3f2a…/wake?x=1` → `/api/v1/teams/members/:id/wake`.
 */
export function routeKey(originalUrl: string): string {
  const path = originalUrl.split("?")[0] ?? "/";
  return path
    .split("/")
    .map((seg) =>
      UUID_RE.test(seg) || NUMERIC_RE.test(seg) || TOKEN_RE.test(seg)
        ? ":id"
        : seg,
    )
    .join("/");
}
