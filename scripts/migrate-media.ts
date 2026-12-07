/**
 * M2.2 — move every WordPress-hosted article cover onto the media origin.
 *
 * 9,755 rows still point at `https://www.lawyard.org/wp-content/…` (9,722
 * published, 33 not — the 33 matter because a draft published later would 404).
 * On the day WordPress retires, every one of those covers dies with it.
 *
 * What this does, per distinct source URL:
 *
 *   1. download once, with retries, a throttle and an honest user-agent;
 *   2. sniff the magic bytes, strip metadata, encode the three WebP derivatives
 *      through the same pipeline uploads use (`lib/media/ingest.ts`);
 *   3. HEAD-then-PUT each derivative, so a restart writes nothing twice;
 *   4. point the row at the hero variant, but only if the row still holds the
 *      URL we read — a manual edit during the run is never clobbered.
 *
 * Distinct URLs are fewer than rows (4,538 vs 9,755) because the same image is
 * reused across posts. The derivatives are encoded once per URL and re-keyed per
 * slug, so a duplicate costs a HEAD and a row update, not another encode.
 *
 * Usage:
 *   pnpm media:migrate                     # dry run, samples 20 URLs end to end
 *   pnpm media:migrate --sample 50         # bigger sample, still writes nothing
 *   pnpm media:migrate --apply             # write: upload + update rows
 *   pnpm media:migrate --apply --limit 25  # a bounded first batch
 *   pnpm media:migrate --apply --slug some-article-slug
 *
 * State lives in `data/media-migration/state.json`; failures are itemised in
 * `data/media-migration/failures.json` and printed at the end. Killing the run
 * and starting it again resumes from the state file and the database.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { ingestImage, MAX_UPLOAD_BYTES } from "../lib/media/ingest";
import { publishObjects, type ObjectStore } from "../lib/media/publish";
import { headObject, isConfigured, putObject } from "../lib/media/r2";
import { articleCoverKey, mediaUrl, type CoverVariant } from "../lib/media-paths";
import { slugify } from "../lib/slug";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATE_DIR = join(REPO, "data", "media-migration");
const STATE_FILE = join(STATE_DIR, "state.json");
const FAILURE_FILE = join(STATE_DIR, "failures.json");

const WP_COVER = /^https?:\/\/(www\.)?lawyard\.org\/wp-content\//i;
const USER_AGENT = "LawyardMediaMigration/1.0 (+https://lawyard.org; media@lawyard.org)";

interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  status: string;
  featured_image: string;
}

interface DoneRecord {
  url: string;
  key: string;
  sha1: string;
  bytes: number;
  /** True when the source needed a lenient decode (truncated JPEG). */
  lenient?: boolean;
  at: string;
}

interface FailureRecord {
  id: string;
  slug: string;
  url: string;
  kind: string;
  detail: string;
  at: string;
}

interface State {
  startedAt: string;
  updatedAt: string;
  done: Record<string, DoneRecord>;
  failed: Record<string, FailureRecord>;
  totals: { downloaded: number; uploaded: number; skipped: number; bytesWritten: number };
}

interface Options {
  apply: boolean;
  limit: number | null;
  slug: string | null;
  sample: number;
  rate: number;
}

// ---------------------------------------------------------------- environment

/** Node does not read `.env.local`; the app does. Same file, same precedence. */
function loadEnv(): void {
  const file = join(REPO, ".env.local");
  if (!existsSync(file)) throw new Error(`No .env.local at ${file}`);
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const equals = trimmed.indexOf("=");
    if (equals === -1) continue;
    const key = trimmed.slice(0, equals).trim();
    const value = trimmed.slice(equals + 1).trim().replace(/^"|"$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function parseArgs(argv: string[]): Options {
  const options: Options = { apply: false, limit: null, slug: null, sample: 20, rate: 5 };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--apply") options.apply = true;
    else if (arg === "--limit") options.limit = Number.parseInt(argv[++index] ?? "", 10);
    else if (arg === "--slug") options.slug = argv[++index] ?? null;
    else if (arg === "--sample") options.sample = Number.parseInt(argv[++index] ?? "20", 10);
    else if (arg === "--rate") options.rate = Number.parseFloat(argv[++index] ?? "5");
    else throw new Error(`Unknown argument ${arg}`);
  }
  if (options.limit !== null && !Number.isFinite(options.limit)) throw new Error("--limit needs a number");
  if (!Number.isFinite(options.sample) || options.sample < 0) throw new Error("--sample needs a number");
  if (!Number.isFinite(options.rate) || options.rate <= 0) throw new Error("--rate needs a positive number");
  return options;
}

// --------------------------------------------------------------------- state

function emptyState(): State {
  const now = new Date().toISOString();
  return {
    startedAt: now,
    updatedAt: now,
    done: {},
    failed: {},
    totals: { downloaded: 0, uploaded: 0, skipped: 0, bytesWritten: 0 },
  };
}

function loadState(): State {
  if (!existsSync(STATE_FILE)) return emptyState();
  try {
    return { ...emptyState(), ...JSON.parse(readFileSync(STATE_FILE, "utf8")) } as State;
  } catch {
    throw new Error(`${STATE_FILE} is not valid JSON; fix or move it before running`);
  }
}

function saveState(state: State): void {
  mkdirSync(STATE_DIR, { recursive: true });
  state.updatedAt = new Date().toISOString();
  const temporary = `${STATE_FILE}.tmp`;
  writeFileSync(temporary, JSON.stringify(state, null, 2));
  renameSync(temporary, STATE_FILE);

  const failures = Object.values(state.failed);
  writeFileSync(FAILURE_FILE, JSON.stringify(failures, null, 2));
}

// ------------------------------------------------------------------ throttle

function throttled(rate: number): () => Promise<void> {
  const interval = 1000 / rate;
  let next = 0;
  return async () => {
    const now = Date.now();
    const wait = Math.max(0, next - now);
    next = Math.max(now, next) + interval;
    if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  };
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Run `fn` over `items`, `limit` at a time, preserving nothing but completion. */
async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const current = index++;
      if (current >= items.length) return;
      await fn(items[current]);
    }
  });
  await Promise.all(workers);
}

type UpdateOutcome = { ok: true; changed: boolean } | { ok: false; detail: string };

/**
 * Point the row at the new URL, but only if it still holds the URL we read.
 * Retried: the first batch lost one row to a transient `fetch failed` against
 * Supabase, and a network blip should not become a permanent skip.
 */
async function updateRow(
  supabase: SupabaseClient,
  id: string,
  source: string,
  heroUrl: string
): Promise<UpdateOutcome> {
  let detail = "unknown";
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const { data, error } = await supabase
      .from("articles")
      .update({ featured_image: heroUrl })
      .eq("id", id)
      .eq("featured_image", source)
      .select("id");

    if (!error) {
      if ((data ?? []).length > 0) return { ok: true, changed: true };

      // Zero rows updated means the row no longer held `source`. That is either
      // another worker of this run getting there first — in which case the value
      // is already right — or a real manual edit, which must be respected.
      const { data: current } = await supabase
        .from("articles")
        .select("featured_image")
        .eq("id", id)
        .maybeSingle();
      if (current?.featured_image === heroUrl) return { ok: true, changed: true };
      if (current?.featured_image !== source) return { ok: true, changed: false };
    } else {
      detail = error.message;
    }
    await sleep(500 * attempt);
  }
  return { ok: false, detail };
}

// ------------------------------------------------------------------ download

type Download = { ok: true; bytes: Buffer; contentType: string | null } | { ok: false; kind: string; detail: string };

/** A single request. The signal is aborted by the caller's hard timeout. */
async function attemptDownload(url: string, signal: AbortSignal): Promise<Download> {
  const response = await fetch(url, {
    redirect: "follow",
    signal,
    headers: { "user-agent": USER_AGENT, accept: "image/*,*/*;q=0.8" },
  });

  if (!response.ok) {
    return { ok: false, kind: `http-${response.status}`, detail: response.statusText || "no status text" };
  }

  const declared = response.headers.get("content-length");
  if (declared && Number(declared) > MAX_UPLOAD_BYTES) {
    return { ok: false, kind: "too-large", detail: `${declared} bytes, cap is ${MAX_UPLOAD_BYTES}` };
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_UPLOAD_BYTES) {
    return { ok: false, kind: "too-large", detail: `${bytes.length} bytes, cap is ${MAX_UPLOAD_BYTES}` };
  }
  // A body that ends early is a truncated transfer, not a corrupt image. Without
  // this check the truncated bytes reach sharp and surface as "premature end of
  // JPEG image", which reads like a bad file on the source and is not retried.
  if (declared && Number(declared) !== bytes.length) {
    return { ok: false, kind: "truncated", detail: `expected ${declared} bytes, received ${bytes.length}` };
  }
  return { ok: true, bytes, contentType: response.headers.get("content-type") };
}

const ATTEMPT_TIMEOUT_MS = 45_000;

/**
 * Download with retries. The timeout is a wall-clock race, not just an abort
 * signal: on 2026-12-07 a stalled connection to the WordPress host sat inside
 * `await` for seven minutes with the signal already fired, and a migration that
 * can hang is a migration that never finishes.
 */
async function download(url: string, gate: () => Promise<void>): Promise<Download> {
  let last: Download = { ok: false, kind: "network", detail: "never attempted" };

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await gate();

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const hardStop = new Promise<Download>((done) => {
        timer = setTimeout(
          () => done({ ok: false, kind: "timeout", detail: `no complete response in ${ATTEMPT_TIMEOUT_MS}ms` }),
          ATTEMPT_TIMEOUT_MS
        );
        timer.unref?.();
      });

      const result = await Promise.race([attemptDownload(url, controller.signal), hardStop]);
      if (result.ok) return result;

      last = result;
      // A 4xx other than 429 is permanent; retrying only annoys the host.
      if (result.kind.startsWith("http-") && !["http-429", "http-500", "http-502", "http-503", "http-504"].includes(result.kind)) {
        return last;
      }
      console.error(`      retry ${attempt}/3  ${result.kind}  ${url.split("/").pop()}`);
      await sleep(1000 * 3 ** (attempt - 1));
    } catch (error) {
      last = { ok: false, kind: "network", detail: error instanceof Error ? error.message : String(error) };
      console.error(`      retry ${attempt}/3  ${last.detail}`);
      await sleep(1000 * 3 ** (attempt - 1));
    } finally {
      controller.abort();
      if (timer) clearTimeout(timer);
    }
  }

  return last;
}

// --------------------------------------------------------------------- main

async function main(): Promise<void> {
  loadEnv();
  const options = parseArgs(process.argv.slice(2));

  if (!isConfigured()) throw new Error("R2_* is not configured; refusing to run");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing");
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const state = loadState();
  const gate = throttled(options.rate);
  const store: ObjectStore = { head: headObject, put: putObject };

  console.log(options.apply ? "MODE  apply" : "MODE  dry run (nothing is written)");
  console.log(`STATE ${STATE_FILE}  (${Object.keys(state.done).length} done, ${Object.keys(state.failed).length} failed)`);

  // --- select every row still pointing at WordPress -------------------------
  const rows: ArticleRow[] = [];
  for (let from = 0; ; from += 1000) {
    let query = supabase
      .from("articles")
      .select("id,slug,title,status,featured_image")
      .like("featured_image", "https://www.lawyard.org%")
      .order("id")
      .range(from, from + 999);
    if (options.slug) query = query.eq("slug", options.slug);

    const { data, error } = await query;
    if (error) throw new Error(`Could not read articles: ${error.message}`);
    rows.push(...((data ?? []) as ArticleRow[]));
    if ((data ?? []).length < 1000) break;
  }

  // A failure that a later pass fixed is not a failure. Anything recorded but no
  // longer pointing at WordPress has been dealt with — drop it so the final
  // report is the truth, not a history.
  const stillPending = new Set(rows.map((row) => row.id));
  const resolved = Object.keys(state.failed).filter((id) => !stillPending.has(id));
  if (resolved.length) {
    for (const id of resolved) delete state.failed[id];
    console.log(`PRUNED ${resolved.length} failure(s) that a later pass resolved`);
    saveState(state);
  }


  if (rows.length === 0) {
    console.log("Nothing to do: no article points at the WordPress host.");
    return;
  }

  // Group by source URL: the same image is reused across posts.
  const groups = new Map<string, ArticleRow[]>();
  for (const row of rows) {
    if (!WP_COVER.test(row.featured_image)) continue;
    const group = groups.get(row.featured_image) ?? [];
    group.push(row);
    groups.set(row.featured_image, group);
  }

  const slugChanges = rows.filter((row) => slugify(row.slug) !== row.slug.trim().toLowerCase());
  console.log(
    `ROWS  ${rows.length}  |  distinct URLs ${groups.size}  |  duplicates ${rows.length - groups.size}` +
      `  |  slugs normalised ${slugChanges.length}`
  );

  const queue = [...groups.entries()].slice(0, options.limit ?? groups.size);

  // --- dry run --------------------------------------------------------------
  if (!options.apply) {
    const step = Math.max(1, Math.floor(queue.length / Math.max(1, options.sample)));
    const sample = options.sample === 0 ? [] : queue.filter((_, index) => index % step === 0).slice(0, options.sample);

    console.log(`\nSAMPLE ${sample.length} of ${queue.length} URLs, downloaded and ingested but not written:\n`);
    let sampledHeroBytes = 0;
    let sampledOk = 0;
    for (const [source, group] of sample) {
      const row = group[0];
      const slug = slugify(row.slug);
      const result = await download(source, gate);
      if (!result.ok) {
        console.log(`  FAIL  ${slug}  ${result.kind}  ${result.detail}`);
        continue;
      }
      try {
        const { manifest } = await ingestImage({
          bytes: result.bytes,
          alt: row.title || slug,
          target: { kind: "article-cover", slug },
        });
        const hero = manifest.variants[0];
        sampledHeroBytes += manifest.variants.reduce((sum, variant) => sum + variant.bytes, 0);
        sampledOk += 1;
        const existing = await headObject(hero.key);
        console.log(
          `  ok    ${slug}\n` +
            `        ${source}\n` +
            `        ${manifest.sourceFormat} ${manifest.width}x${manifest.height} ${result.bytes.length}b` +
            ` -> ${hero.width}x${hero.height} ${hero.bytes}b  ${hero.key}` +
            `  ${existing.exists ? "(already stored)" : ""}` +
            (group.length > 1 ? `  [shared by ${group.length} rows]` : "")
        );
      } catch (error) {
        console.log(`  FAIL  ${slug}  ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (sampledOk > 0) {
      const perRow = sampledHeroBytes / sampledOk;
      console.log(
        `\nProjection: ~${(perRow / 1024).toFixed(0)}KB of derivatives per row` +
          ` -> ~${((perRow * rows.length) / 1048576).toFixed(0)}MB for ${rows.length} rows`
      );
    }

    console.log(`\nDry run complete. ${queue.length} URLs would be processed; nothing was uploaded or updated.`);
    if (slugChanges.length) {
      console.log(
        `\n${slugChanges.length} slugs are not valid media-key slugs (D28) and would be normalised, e.g.:`
      );
      for (const row of slugChanges.slice(0, 5)) console.log(`  ${row.slug}  ->  ${slugify(row.slug)}`);
    }
    return;
  }

  // --- apply ---------------------------------------------------------------
  const startedAt = Date.now();
  let processed = 0;
  let uploaded = 0;
  let skipped = 0;
  let bytesWritten = 0;
  let failed = 0;

  const processGroup = async ([source, group]: [string, ArticleRow[]]): Promise<void> => {
    processed += 1;

    const pending = group.filter((row) => {
      const done = state.done[row.id];
      return !(done && done.url === source);
    });
    if (pending.length === 0) return;

    const result = await download(source, gate);
    if (!result.ok) {
      for (const row of pending) {
        state.failed[row.id] = {
          id: row.id,
          slug: row.slug,
          url: source,
          kind: result.kind,
          detail: result.detail,
          at: new Date().toISOString(),
        };
        delete state.done[row.id];
        failed += 1;
      }
      saveState(state);
      return;
    }

    state.totals.downloaded += 1;

    // Encode once for the group, then re-key per slug — duplicates are 53% of
    // rows. Encoding needs a slug for the key, so the first usable one seeds it.
    const seed = pending.find((row) => slugify(row.slug));
    if (!seed) {
      for (const row of pending) {
        state.failed[row.id] = {
          id: row.id,
          slug: row.slug,
          url: source,
          kind: "empty-slug",
          detail: "slug is empty after normalisation; cannot build a media key",
          at: new Date().toISOString(),
        };
        failed += 1;
      }
      saveState(state);
      return;
    }

    let encoded: Awaited<ReturnType<typeof ingestImage>>;
    let lenient = false;
    const alt = (seed.title || slugify(seed.slug)).slice(0, 300);
    const target = { kind: "article-cover" as const, slug: slugify(seed.slug) };

    try {
      encoded = await ingestImage({ bytes: result.bytes, alt, target });
    } catch (strictError) {
      // 22 covers on the old host end before their end-of-image marker. They
      // render in a browser today; a decoder that refuses them would make the
      // migration the moment they vanish. Decode leniently, and say so.
      try {
        encoded = await ingestImage({ bytes: result.bytes, alt, target, failOn: "none" });
        lenient = true;
        console.error(
          `      lenient decode  ${source.split("/").pop()}  (${
            strictError instanceof Error ? strictError.message : String(strictError)
          })`
        );
      } catch (error) {
        for (const row of pending) {
          state.failed[row.id] = {
            id: row.id,
            slug: row.slug,
            url: source,
            kind: "ingest",
            detail: error instanceof Error ? error.message : String(error),
            at: new Date().toISOString(),
          };
          failed += 1;
        }
        saveState(state);
        return;
      }
    }

    const hero = encoded.manifest.variants[0];

    // Rows in a group are independent, and each one costs two R2 round trips
    // plus one database write. Four at a time turns a 3-hour pass into ~45
    // minutes without changing the number of requests.
    await mapLimit(pending, 4, async (row) => {
      const slug = slugify(row.slug);
      if (!slug) {
        state.failed[row.id] = {
          id: row.id,
          slug: row.slug,
          url: source,
          kind: "empty-slug",
          detail: "slug is empty after normalisation; cannot build a media key",
          at: new Date().toISOString(),
        };
        failed += 1;
        return;
      }

      try {
        const objects = encoded.objects.map((object, index) => ({
          ...object,
          key: articleCoverKey(slug, encoded.manifest.variants[index].variant as CoverVariant),
        }));

        const report = await publishObjects(objects, store);
        uploaded += report.uploaded.length;
        skipped += report.skipped.length;
        bytesWritten += report.bytesWritten;
        state.totals.uploaded += report.uploaded.length;
        state.totals.skipped += report.skipped.length;
        state.totals.bytesWritten += report.bytesWritten;

        const heroUrl = mediaUrl(articleCoverKey(slug, hero.variant as CoverVariant));
        const outcome = await updateRow(supabase, row.id, source, heroUrl);

        if (!outcome.ok) throw new Error(`update failed: ${outcome.detail}`);
        if (!outcome.changed) {
          state.failed[row.id] = {
            id: row.id,
            slug: row.slug,
            url: source,
            kind: "row-changed",
            detail: "featured_image no longer matched at update time; left untouched",
            at: new Date().toISOString(),
          };
          failed += 1;
          return;
        }

        state.done[row.id] = {
          url: source,
          key: heroUrl.replace("https://media.lawyard.org/", ""),
          sha1: encoded.manifest.sha1,
          bytes: hero.bytes,
          lenient,
          at: new Date().toISOString(),
        };
        delete state.failed[row.id];
      } catch (error) {
        state.failed[row.id] = {
          id: row.id,
          slug: row.slug,
          url: source,
          kind: "ingest",
          detail: error instanceof Error ? error.message : String(error),
          at: new Date().toISOString(),
        };
        failed += 1;
      }
    });

    saveState(state);

    if (processed % 10 === 0) {
      const elapsed = (Date.now() - startedAt) / 1000;
      const rate = processed / Math.max(1, elapsed);
      const remaining = Math.round((queue.length - processed) / Math.max(0.001, rate));
      console.log(
        `  ${processed}/${queue.length} urls  uploaded ${uploaded}  skipped ${skipped}  failed ${failed}` +
          `  ${(bytesWritten / 1048576).toFixed(1)}MB  ~${Math.round(remaining / 60)}min left`
      );
    }
  };

  // A download from Bluehost takes ~2.4s but the throttle only caps the rate of
  // starts. Three groups in flight overlaps the transfer without asking the host
  // for more requests per second.
  await mapLimit(queue, 3, processGroup);

  saveState(state);

  const failureList = Object.values(state.failed);
  console.log(
    `\nDONE  ${processed} urls  |  uploaded ${uploaded}  |  skipped ${skipped}  |  failed ${failed}` +
      `  |  ${(bytesWritten / 1048576).toFixed(1)}MB written  |  ${Object.keys(state.done).length} rows done`
  );

  if (failureList.length) {
    console.log(`\n${failureList.length} failures, itemised in ${FAILURE_FILE}:`);
    for (const failure of failureList.slice(0, 25)) {
      console.log(`  ${failure.slug}  ${failure.kind}  ${failure.detail}`);
    }
    if (failureList.length > 25) console.log(`  … ${failureList.length - 25} more`);
  }
}

main().catch((error) => {
  console.error(`\nmigrate-media failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
