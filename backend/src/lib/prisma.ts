import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@prisma/client";

import { env } from "../config/env.js";
import { step } from "./api-flow.js";
import { log } from "./logger.js";

/**
 * Single shared Prisma client. Prisma 7 connects through a driver
 * adapter (`@prisma/adapter-pg`); the URL comes from `env`. The
 * `globalThis` guard keeps `tsx watch` hot-reloads from opening a new
 * connection pool on every restart.
 *
 * The `$extends` hook feeds every query into the API-flow tracer
 * (`lib/api-flow.ts`) as a `db` step — a no-op when tracing is off.
 *
 * Query logging:
 * - `PRISMA_LOG_QUERIES` (default on in development) → Prisma's own
 *   `log: ["query"]`, printing every SQL statement.
 * - Any operation slower than `SLOW_QUERY_MS` (default 200) is logged
 *   as a `slow_query` warning in every non-test environment, so
 *   production only records the queries worth looking at.
 */
function createClient() {
  const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
  const logLevels: Prisma.LogLevel[] = env.PRISMA_LOG_QUERIES
    ? ["query", "info", "warn", "error"]
    : ["warn", "error"];

  return new PrismaClient({ adapter, log: logLevels }).$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        const start = Date.now();
        try {
          return await query(args);
        } finally {
          const ms = Date.now() - start;
          const label = `${model ?? "raw"}.${operation}`;
          step("db", label, { ms });
          if (ms > env.SLOW_QUERY_MS && env.NODE_ENV !== "test") {
            log(
              "warn",
              "slow_query",
              { query: label, ms, thresholdMs: env.SLOW_QUERY_MS },
              `[slow query] ${label} ${ms}ms (> ${env.SLOW_QUERY_MS}ms)`,
            );
          }
        }
      },
    },
  });
}

type Client = ReturnType<typeof createClient>;

const globalForPrisma = globalThis as unknown as {
  prisma?: Client;
};

export const prisma: Client = globalForPrisma.prisma ?? createClient();

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
