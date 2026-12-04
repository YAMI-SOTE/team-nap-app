#!/usr/bin/env node
/**
 * Per-route latency report from JSON request logs (LOG_FORMAT=json).
 *
 *   docker compose logs backend --no-log-prefix --since 24h \
 *     | node scripts/latency-report.mjs
 *   node scripts/latency-report.mjs app.log [more.log …]
 *
 * Options:
 *   --min-count N   hide routes with fewer than N requests (default 1)
 *   --sort KEY      p95 (default) | p50 | count | route
 *   --json          print the result as JSON instead of a table
 *
 * Non-JSON lines (text logs, Prisma warnings, stack traces) are skipped.
 * No dependencies — runs anywhere Node 18+ is installed.
 */
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";

const args = process.argv.slice(2);
const opt = { minCount: 1, sort: "p95", json: false, files: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--min-count") opt.minCount = Number(args[++i]);
  else if (a === "--sort") opt.sort = args[++i];
  else if (a === "--json") opt.json = true;
  else if (a === "-h" || a === "--help") {
    console.log(
      "usage: node scripts/latency-report.mjs [--min-count N] [--sort p95|p50|count|route] [--json] [file …]",
    );
    process.exit(0);
  } else opt.files.push(a);
}

/** @type {Map<string, { ms: number[]; errors: number }>} */
const byRoute = new Map();

async function consume(stream) {
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  for await (const line of rl) {
    const start = line.indexOf("{");
    if (start === -1) continue;
    let rec;
    try {
      rec = JSON.parse(line.slice(start));
    } catch {
      continue;
    }
    if (rec?.event !== "request" || typeof rec.ms !== "number") continue;
    const key = `${rec.method} ${rec.route}`;
    let bucket = byRoute.get(key);
    if (!bucket) byRoute.set(key, (bucket = { ms: [], errors: 0 }));
    bucket.ms.push(rec.ms);
    if (rec.status >= 500) bucket.errors++;
  }
}

/** Nearest-rank percentile on a sorted array. */
function pct(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

if (opt.files.length === 0) await consume(process.stdin);
else for (const f of opt.files) await consume(createReadStream(f));

const rows = [...byRoute.entries()]
  .map(([route, { ms, errors }]) => {
    const s = ms.sort((a, b) => a - b);
    return {
      route,
      count: s.length,
      p50: pct(s, 50),
      p95: pct(s, 95),
      p99: pct(s, 99),
      max: s[s.length - 1],
      errors5xx: errors,
    };
  })
  .filter((r) => r.count >= opt.minCount)
  .sort((a, b) =>
    opt.sort === "route" ? a.route.localeCompare(b.route) : b[opt.sort] - a[opt.sort],
  );

if (opt.json) {
  console.log(JSON.stringify(rows, null, 2));
} else if (rows.length === 0) {
  console.error('No request logs found. Is the backend running with LOG_FORMAT=json?');
  process.exitCode = 1;
} else {
  const header = ["route", "count", "p50", "p95", "p99", "max", "5xx"];
  const table = rows.map((r) => [
    r.route,
    String(r.count),
    `${r.p50}ms`,
    `${r.p95}ms`,
    `${r.p99}ms`,
    `${r.max}ms`,
    String(r.errors5xx),
  ]);
  const widths = header.map((h, i) =>
    Math.max(h.length, ...table.map((row) => row[i].length)),
  );
  const fmt = (row) =>
    row.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join("  ");
  console.log(fmt(header));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  for (const row of table) console.log(fmt(row));
}
