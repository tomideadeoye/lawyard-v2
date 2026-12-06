#!/usr/bin/env node
/**
 * Render docs/SCHEMA.md from the database itself.
 *
 * Schema drift has outrun prose twice: the homepage asked for
 * `podcasts.featured_image` (a column that never existed) and everyone still
 * talks about `articles.published_at`, which was replaced by `scheduled_date`.
 * Hand-written column lists rot the moment a migration lands, so this reads
 * PostgREST's own OpenAPI document and writes the truth.
 *
 * Usage:
 *   node scripts/schema-doc.mjs            # writes docs/SCHEMA.md
 *   node scripts/schema-doc.mjs --check    # fails if the file is out of date
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */

import { readFileSync, writeFileSync } from 'node:fs';

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OUT = 'docs/SCHEMA.md';
const CHECK = process.argv.includes('--check');

if (!URL_BASE || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const res = await fetch(`${URL_BASE}/rest/v1/`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
if (!res.ok) {
  console.error(`OpenAPI fetch failed: ${res.status}`);
  process.exit(1);
}
const spec = await res.json();
const definitions = spec.definitions ?? {};

const KNOWN_DRIFT = [
  '`articles` has **no `published_at`** — publishing time is `created_at`, and future publishing is `scheduled_date`. Code or docs that still say `published_at` are stale.',
  '`podcasts` has **no `featured_image`** — a video poster is derived from `media_url` (see `lib/images.ts` → `videoThumb`).',
  '`podcasts.media_url` may contain a `url|url` pair from the WordPress import; use `videoSourceUrl()` rather than splitting in place.',
];

function cell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim() || '—';
}

/** PostgREST descriptions embed XML-ish markers; turn them into something readable. */
function note(desc) {
  if (!desc) return '—';
  const text = String(desc);
  if (/<pk\/>/.test(text)) return 'Primary key';
  const fk = text.match(/<fk table='([^']+)' column='([^']+)'\/>/);
  if (fk) return `→ ${fk[1]}.${fk[2]}`;
  return cell(text.replace(/<[^>]+>/g, ''));
}

function type(prop) {
  if (prop.enum) return `enum(${prop.enum.join(' | ')})`;
  const format = prop.format && prop.format !== 'text' ? prop.format : null;
  return format ?? prop.type ?? '—';
}

const lines = [];
lines.push('# Database schema');
lines.push('');
lines.push('**Generated — do not edit by hand.** Source: the PostgREST OpenAPI document for the live project,');
lines.push(`which is the same contract the application queries. Regenerate with \`node scripts/schema-doc.mjs\`.`);
lines.push('');
lines.push('Why this file exists: a wrong column name returns `{ data: null, error }`, and code that reads');
lines.push('only `data` renders it as "no content". Two shipped bugs were exactly that. The canonical column');
lines.push('list belongs next to the code, generated, not remembered.');
lines.push('');
lines.push('## Known drift');
lines.push('');
for (const note of KNOWN_DRIFT) lines.push(`- ${note}`);
lines.push('');
lines.push(`## Tables (${Object.keys(definitions).length})`);
lines.push('');
lines.push('| Table | Columns |');
lines.push('|---|---|');
for (const [table, def] of Object.entries(definitions).sort()) {
  lines.push(`| [\`${table}\`](#${table}) | ${Object.keys(def.properties ?? {}).length} |`);
}
lines.push('');

for (const [table, def] of Object.entries(definitions).sort()) {
  const required = new Set(def.required ?? []);
  const columns = Object.entries(def.properties ?? {});
  lines.push(`### ${table}`);
  lines.push('');
  if (def.description) {
    lines.push(def.description);
    lines.push('');
  }
  lines.push('| Column | Type | Null | Notes |');
  lines.push('|---|---|---|---|');
  for (const [name, prop] of columns) {
    lines.push(`| \`${name}\` | ${cell(type(prop))} | ${required.has(name) ? 'no' : 'yes'} | ${note(prop.description)} |`);
  }
  lines.push('');
}

const rendered = lines.join('\n');

if (CHECK) {
  let current = '';
  try {
    current = readFileSync(OUT, 'utf8');
  } catch {
    /* missing counts as stale */
  }
  if (current !== rendered) {
    console.error(`${OUT} is out of date — run node scripts/schema-doc.mjs`);
    process.exit(1);
  }
  console.log(`${OUT} matches the database`);
} else {
  writeFileSync(OUT, rendered);
  console.log(`wrote ${OUT} — ${Object.keys(definitions).length} tables`);
}
