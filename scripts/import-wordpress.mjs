#!/usr/bin/env node
/**
 * import-wordpress.mjs — manual WordPress → articles sync.
 *
 * The production site does this on a schedule (see app/api/sync/wordpress and
 * the cron entry in vercel.json). This script runs the same code from a laptop:
 * useful for a one-off backfill or to catch up after a window where the cron
 * did not run.
 *
 *   node scripts/import-wordpress.mjs                 # since the newest row
 *   node scripts/import-wordpress.mjs --since 2026-06-12
 *
 * `--since` accepts a bare date (midnight is assumed) or a full timestamp.
 * A failed fetch exits non-zero — "nothing new" and "the request was refused"
 * used to print the same line, which hid a six-day stall on the front page.
 */
import fs from "node:fs";
import path from "node:path";

const envFile = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) process.env[match[1]] ??= match[2].replace(/^["']|["']$/g, "");
  }
}

const args = process.argv.slice(2);
const sinceIndex = args.indexOf("--since");
const since = sinceIndex !== -1 ? args[sinceIndex + 1] : undefined;

const { syncWordPress } = await import("../lib/wordpress-sync.ts");

try {
  const result = await syncWordPress({ since, limit: 500 });
  console.log(
    `fetched ${result.fetched} · inserted ${result.inserted} · already present ${result.skipped} · failed ${result.failed}` +
      (result.newest ? ` · newest ${result.newest}` : "")
  );
} catch (error) {
  console.error(`sync failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
