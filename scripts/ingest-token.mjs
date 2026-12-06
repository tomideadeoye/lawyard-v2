#!/usr/bin/env node
/**
 * Create, list and revoke tokens for `POST /api/ingest/articles`.
 *
 * The plaintext token is printed once and never stored — only its SHA-256 hash
 * goes into the database. If it is lost, create another and revoke the old one.
 *
 *   node scripts/ingest-token.mjs create "Editorial automation"
 *   node scripts/ingest-token.mjs list
 *   node scripts/ingest-token.mjs revoke <id>
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (read from
 * `.env.local` when present).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const envFile = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) process.env[match[1]] ??= match[2].replace(/^["']|["']$/g, "");
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const [command, ...rest] = process.argv.slice(2);

const hash = (token) => crypto.createHash("sha256").update(token).digest("hex");

async function create(name) {
  if (!name || !name.trim()) {
    console.error('Usage: node scripts/ingest-token.mjs create "Name of the integration"');
    process.exit(1);
  }

  const token = `lyi_${crypto.randomBytes(32).toString("base64url")}`;
  const { data, error } = await supabase
    .from("article_ingest_tokens")
    .insert({ name: name.trim(), token_hash: hash(token) })
    .select("id, name, created_at")
    .single();

  if (error) {
    console.error("Could not create the token:", error.message);
    process.exit(1);
  }

  console.log("\nToken created. It is shown once and cannot be recovered.\n");
  console.log(`  name:  ${data.name}`);
  console.log(`  id:    ${data.id}`);
  console.log(`  token: ${token}\n`);
  console.log("Store it in the integration's secret store, not in the repository.");
}

async function list() {
  const { data, error } = await supabase
    .from("article_ingest_tokens")
    .select("id, name, scopes, created_at, last_used_at, revoked_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not list tokens:", error.message);
    process.exit(1);
  }
  if (!data?.length) {
    console.log("No ingest tokens yet.");
    return;
  }

  for (const row of data) {
    const state = row.revoked_at ? "revoked" : "active";
    console.log(
      `${state.padEnd(8)} ${row.id}  ${row.name}  created ${row.created_at.slice(0, 10)}` +
        (row.last_used_at ? `  last used ${row.last_used_at.slice(0, 10)}` : "  never used")
    );
  }
}

async function revoke(id) {
  if (!id) {
    console.error("Usage: node scripts/ingest-token.mjs revoke <id>");
    process.exit(1);
  }
  const { error } = await supabase
    .from("article_ingest_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    console.error("Could not revoke the token:", error.message);
    process.exit(1);
  }
  console.log(`Revoked ${id}. Requests using it now fail with 401.`);
}

const commands = { create, list, revoke };
if (!commands[command]) {
  console.error("Usage: node scripts/ingest-token.mjs <create|list|revoke> [argument]");
  process.exit(1);
}

commands[command](...rest).catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
