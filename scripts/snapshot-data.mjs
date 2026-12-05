#!/usr/bin/env node
/**
 * snapshot-data.mjs — logical snapshot of the database to private storage.
 *
 * The project is on Supabase's free plan, which ships no daily backups and no
 * point-in-time recovery. This is the stopgap: a gzipped JSONL copy of every
 * public table (plus the non-secret parts of `auth.users`) written to a private
 * bucket, with a short retention window.
 *
 *   node scripts/snapshot-data.mjs            # take a snapshot
 *   node scripts/snapshot-data.mjs --list     # what is stored
 *   node scripts/snapshot-data.mjs --keep 14  # change retention (default 7)
 *
 * It is not a substitute for PITR: it cannot restore to a second, and it only
 * captures data, not functions, policies or triggers. Turn on the paid plan when
 * the numbers justify it.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createClient } from "@supabase/supabase-js";

const envFile = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) process.env[match[1]] ??= match[2].replace(/^["']|["']$/g, "");
  }
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = "backups";
const PAGE = 1000;

if (!URL || !KEY) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}

const supabase = createClient(URL, KEY, { auth: { persistSession: false } });

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1] ?? fallback;
};

async function publicTables() {
  const res = await fetch(`${URL}/rest/v1/`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: "application/openapi+json" },
  });
  if (!res.ok) throw new Error(`could not read the schema: HTTP ${res.status}`);
  const spec = await res.json();
  const defs = spec.definitions || spec.components?.schemas || {};
  return Object.keys(defs).sort();
}

async function dumpTable(table, sink) {
  let from = 0;
  let rows = 0;
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data?.length) break;
    for (const row of data) sink.write(JSON.stringify({ _table: table, ...row }) + "\n");
    rows += data.length;
    if (data.length < PAGE) break;
    from += PAGE;
  }
  return rows;
}

async function dumpAuthUsers(sink) {
  let page = 1;
  let total = 0;
  for (;;) {
    const res = await fetch(`${URL}/auth/v1/admin/users?page=${page}&per_page=1000`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
    });
    if (!res.ok) throw new Error(`auth users: HTTP ${res.status}`);
    const body = await res.json();
    const users = body.users ?? [];
    if (!users.length) break;
    for (const u of users) {
      sink.write(
        JSON.stringify({
          _table: "auth.users",
          id: u.id,
          email: u.email,
          created_at: u.created_at,
          email_confirmed_at: u.email_confirmed_at,
          last_sign_in_at: u.last_sign_in_at,
          user_metadata: u.user_metadata,
          app_metadata: u.app_metadata,
        }) + "\n"
      );
    }
    total += users.length;
    if (users.length < 1000) break;
    page += 1;
  }
  return total;
}

async function ensureBucket() {
  const { data } = await supabase.storage.getBucket(BUCKET);
  if (data) return;
  const { error } = await supabase.storage.createBucket(BUCKET, { public: false });
  if (error && !/already exists/i.test(error.message)) throw error;
}

async function listSnapshots() {
  const { data, error } = await supabase.storage.from(BUCKET).list("", { limit: 100, sortBy: { column: "name", order: "asc" } });
  if (error) throw error;
  return (data ?? []).filter((f) => f.name.endsWith(".jsonl.gz"));
}

async function prune(keep) {
  const files = await listSnapshots();
  const excess = files.slice(0, Math.max(0, files.length - keep));
  if (excess.length) {
    await supabase.storage.from(BUCKET).remove(excess.map((f) => f.name));
  }
  return excess.map((f) => f.name);
}

async function snapshot(keep) {
  await ensureBucket();

  const tables = await publicTables();
  const tmp = path.join(process.cwd(), `.snapshot-${Date.now()}.jsonl`);
  const sink = fs.createWriteStream(tmp);
  const counts = {};

  for (const table of tables) {
    counts[table] = await dumpTable(table, sink);
  }
  counts["auth.users"] = await dumpAuthUsers(sink);

  await new Promise((resolve, reject) => {
    sink.end(() => resolve());
    sink.on("error", reject);
  });

  const raw = fs.readFileSync(tmp);
  const gz = zlib.gzipSync(raw, { level: 9 });
  fs.unlinkSync(tmp);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const name = `${stamp}.jsonl.gz`;
  const manifest = {
    taken_at: new Date().toISOString(),
    tables: counts,
    uncompressed_bytes: raw.length,
    compressed_bytes: gz.length,
  };

  const { error } = await supabase.storage.from(BUCKET).upload(name, gz, {
    contentType: "application/gzip",
    upsert: false,
  });
  if (error) throw error;

  const removed = await prune(keep);

  console.log(
    JSON.stringify(
      {
        snapshot: name,
        tables: Object.keys(counts).length,
        rows: Object.values(counts).reduce((a, b) => a + b, 0),
        uncompressed_mb: +(raw.length / 1048576).toFixed(1),
        compressed_mb: +(gz.length / 1048576).toFixed(1),
        pruned: removed,
        manifest,
      },
      null,
      2
    )
  );
}

const run = async () => {
  if (args.includes("--list")) {
    const files = await listSnapshots();
    console.log(`${files.length} snapshot(s)`);
    for (const f of files) console.log(`  ${f.name}  ${f.metadata?.size ?? "?"} bytes`);
    return;
  }
  await snapshot(Number(flag("--keep", 7)));
};

run().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
