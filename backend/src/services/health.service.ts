import { log } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";

const DB_TIMEOUT_MS = 2000;

export type HealthStatus = {
  status: "ok" | "error";
  service: "team-nap-api";
  timestamp: string;
  uptimeSec: number;
  checks: {
    db: { status: "ok" | "error"; ms: number; error?: "timeout" | "unreachable" };
  };
};

/**
 * Liveness + readiness for external uptime monitors (UptimeRobot etc.)
 * and the app's own connectivity check.
 *
 * Runs `SELECT 1` against Postgres (2s timeout) so a "200 OK" means the
 * API can actually serve requests, not just that the process is up.
 * `status` is "error" when the DB check fails — the controller turns
 * that into a 503 so monitors alert on it.
 *
 * Ollama is deliberately not checked: AI endpoints degrade to rule-based
 * copy when it is down, so it must not mark the whole API unhealthy.
 */
export async function getHealthStatus(): Promise<HealthStatus> {
  const db = await checkDb();
  return {
    status: db.status,
    service: "team-nap-api",
    timestamp: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
    checks: { db },
  };
}

async function checkDb(): Promise<HealthStatus["checks"]["db"]> {
  const start = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new DbTimeout()),
          DB_TIMEOUT_MS,
        );
      }),
    ]);
    return { status: "ok", ms: Date.now() - start };
  } catch (err) {
    const ms = Date.now() - start;
    const reason = err instanceof DbTimeout ? "timeout" : "unreachable";
    // The public response stays generic; the detail goes to the logs.
    log(
      "error",
      "health_db_error",
      { reason, ms, message: lastLine(err) },
      `[health] db ${reason} after ${ms}ms: ${lastLine(err)}`,
    );
    return { status: "error", ms, error: reason };
  } finally {
    clearTimeout(timer);
  }
}

class DbTimeout extends Error {
  constructor() {
    super(`timeout after ${DB_TIMEOUT_MS}ms`);
  }
}

/** Last non-empty line — Prisma puts the driver error at the end. */
function lastLine(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const lines = err.message
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("Invalid `prisma"));
  const code = (err as { code?: unknown }).code;
  return (
    lines.at(-1) ??
    [err.name, typeof code === "string" ? code : undefined]
      .filter(Boolean)
      .join(" ")
  );
}
