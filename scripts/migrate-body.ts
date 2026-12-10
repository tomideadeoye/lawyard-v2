/**
 * M2.3 — move the images and attachments *inside* article bodies off WordPress.
 *
 * The covers were the visible half. These are the ones nobody sees until an
 * article is opened: 570 images and 57 documents on `www.lawyard.org`, linked
 * from 401 articles. They are also the reason promotion cannot simply flip DNS —
 * the moment `www` points at the new app, every one of them 404s.
 *
 * Two things make this different from the cover migration:
 *
 *   - **The URL is inside HTML.** Rewriting means editing `content`, so the
 *     replacement is exact-string and the row is only updated if it still holds
 *     the content that was read. A paragraph is never regenerated from a parse.
 *   - **Lazy-loaded images.** 25 articles carry `<img src="data:image/gif…"
 *     data-src="…wp-content…">` from a WordPress lazyload plugin. The real image
 *     is in `data-src`; leaving the placeholder would migrate nothing while
 *     looking migrated. The rewritten tag drops the placeholder and the srcset
 *     (which pointed at WordPress-only size variants) and keeps alt and size.
 *
 * A separate domain, `www.lawyard.ng`, appears 327 times in these bodies. It no
 * longer resolves — those files are already broken on the live site — so they
 * are counted and left alone rather than silently rewritten to a 404.
 *
 * Usage:
 *   pnpm media:migrate:body                  # dry run: inventory + real samples
 *   pnpm media:migrate:body --apply
 *   pnpm media:migrate:body --apply --limit 20
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient } from "@supabase/supabase-js";

import { ingestImage } from "../lib/media/ingest";
import { ingestDocument, MAX_DOCUMENT_BYTES } from "../lib/media/documents";
import { publishObjects, type ObjectStore } from "../lib/media/publish";
import { headObject, isConfigured, putObject } from "../lib/media/r2";
import { articleInlineKey, mediaUrl } from "../lib/media-paths";
import { createThrottle, downloadRemote } from "../lib/media/remote";
import { slugify } from "../lib/slug";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATE_DIR = join(REPO, "data", "media-migration");
const STATE_FILE = join(STATE_DIR, "body-state.json");

/** Only the host being retired. `lawyard.ng` is a dead origin, not ours to move. */
const OLD_HOST = /^https?:\/\/(www\.)?lawyard\.org\/wp-content\/uploads\//i;
const URL_PATTERN = /https?:\/\/[A-Za-z0-9.-]+\/wp-content\/uploads\/[^"'\s)>]+/g;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif|bmp|avif)(\?|$)/i;

interface ArticleRow {
  id: string;
  slug: string;
  content: string;
}

interface State {
  startedAt: string;
  updatedAt: string;
  done: Record<string, { images: number; documents: number; at: string }>;
  failed: Record<string, { slug: string; kind: string; detail: string; at: string }>;
}

interface Options {
  apply: boolean;
  limit: number | null;
  sample: number;
  rate: number;
  /** `i/n` — process only every nth article, starting at i. Lets several runs share the tail. */
  slice: [number, number] | null;
}

function loadEnv(): void {
  const file = join(REPO, ".env.local");
  if (!existsSync(file)) throw new Error(`No .env.local at ${file}`);
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const equals = trimmed.indexOf("=");
    if (equals === -1) continue;
    const key = trimmed.slice(0, equals).trim();
    if (!process.env[key]) process.env[key] = trimmed.slice(equals + 1).trim().replace(/^"|"$/g, "");
  }
}

function parseArgs(argv: string[]): Options {
  const options: Options = { apply: false, limit: null, sample: 15, rate: 3, slice: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") options.apply = true;
    else if (arg === "--limit") options.limit = Number.parseInt(argv[++i] ?? "", 10);
    else if (arg === "--sample") options.sample = Number.parseInt(argv[++i] ?? "15", 10);
    else if (arg === "--rate") options.rate = Number.parseFloat(argv[++i] ?? "3");
    else if (arg === "--slice") {
      const [index, total] = (argv[++i] ?? "").split("/").map((value) => Number.parseInt(value, 10));
      if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 0 || index >= total) {
        throw new Error("--slice expects i/n with 0 <= i < n");
      }
      options.slice = [index, total];
    }
    else throw new Error(`Unknown argument ${arg}`);
  }
  return options;
}

function loadState(): State {
  if (existsSync(STATE_FILE)) {
    try {
      return JSON.parse(readFileSync(STATE_FILE, "utf8")) as State;
    } catch {
      throw new Error(`${STATE_FILE} is not valid JSON; move it aside before running`);
    }
  }
  const now = new Date().toISOString();
  return { startedAt: now, updatedAt: now, done: {}, failed: {} };
}

function saveState(state: State): void {
  mkdirSync(STATE_DIR, { recursive: true });
  state.updatedAt = new Date().toISOString();
  const temporary = `${STATE_FILE}.tmp`;
  writeFileSync(temporary, JSON.stringify(state, null, 2));
  renameSync(temporary, STATE_FILE);
}

/** The URL an `<img>` actually loads: `data-src` first, then a real `src`. */
function imageSource(tag: string): string | null {
  const lazy = tag.match(/data-src=["']([^"']+)["']/i)?.[1];
  const plain = tag.match(/\ssrc=["']([^"']+)["']/i)?.[1];
  const candidate = (lazy ?? plain ?? "").trim();
  return candidate.startsWith("http") && !candidate.startsWith("data:") ? candidate : null;
}

const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}=["']([^"']*)["']`, "i"))?.[1] ?? "";

/** A clean `<img>`: the new source, the alt WordPress stored, no lazyload. */
function cleanImageTag(src: string, tag: string): string {
  const width = attribute(tag, "width").replace(/[^0-9]/g, "");
  const height = attribute(tag, "height").replace(/[^0-9]/g, "");
  const alt = attribute(tag, "alt");
  return [
    `<img src="${src}"`,
    `alt="${alt.replace(/"/g, "&quot;")}"`,
    width ? ` width="${width}"` : "",
    height ? ` height="${height}"` : "",
    ` loading="lazy" decoding="async">`,
  ].join("");
}

async function main(): Promise<void> {
  loadEnv();
  const options = parseArgs(process.argv.slice(2));

  if (!isConfigured()) throw new Error("R2_* is not configured; refusing to run");
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  const state = loadState();
  const gate = createThrottle(options.rate);
  const store: ObjectStore = { head: headObject, put: putObject };

  console.log(options.apply ? "MODE  apply" : "MODE  dry run (nothing is written)");

  // ---- inventory ----------------------------------------------------------
  const rows: ArticleRow[] = [];
  for (let from = 0; ; from += 200) {
    const { data, error } = await supabase
      .from("articles")
      .select("id,slug,content")
      .like("content", "%wp-content/uploads%")
      .order("id")
      .range(from, from + 199);
    if (error) throw new Error(`Could not read articles: ${error.message}`);
    rows.push(...((data ?? []) as ArticleRow[]));
    if ((data ?? []).length < 200) break;
  }

  const orgUrls = new Set<string>();
  const otherHosts = new Map<string, number>();
  for (const row of rows) {
    for (const match of (row.content ?? "").matchAll(URL_PATTERN)) {
      const url = match[0];
      if (OLD_HOST.test(url)) orgUrls.add(url);
      else {
        const host = new URL(url).host;
        otherHosts.set(host, (otherHosts.get(host) ?? 0) + 1);
      }
    }
  }

  console.log(`ROWS  ${rows.length} articles  |  lawyard.org files ${orgUrls.size} distinct`);
  for (const [host, count] of [...otherHosts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)) {
    console.log(`      left alone: ${host} — ${count} references`);
  }

  // ---- dry run ------------------------------------------------------------
  if (!options.apply) {
    const all = [...orgUrls];
    const step = Math.max(1, Math.floor(all.length / Math.max(1, options.sample)));
    const sample = options.sample === 0 ? [] : all.filter((_, index) => index % step === 0).slice(0, options.sample);
    let images = 0;
    let documents = 0;

    for (const url of sample) {
      const result = await downloadRemote(url, { gate, cap: MAX_DOCUMENT_BYTES, label: url.split("/").pop() });
      if (!result.ok) {
        console.log(`  FAIL  ${result.kind}  ${url.split("/").pop()}`);
        continue;
      }
      if (IMAGE_EXT.test(url)) {
        try {
          const { manifest } = await ingestImage({
            bytes: result.bytes,
            alt: "sample",
            target: { kind: "article-inline", slug: "sample" },
          });
          images += 1;
          console.log(
            `  image ${manifest.sourceFormat} ${manifest.width}x${manifest.height} ${result.bytes.length}b -> ${manifest.variants[0].bytes}b  ${url.split("/").pop()}`
          );
        } catch (error) {
          console.log(`  FAIL  ${error instanceof Error ? error.message : String(error)}  ${url.split("/").pop()}`);
        }
        continue;
      }
      const document = ingestDocument({ bytes: result.bytes, sourceUrl: url });
      documents += 1;
      console.log(`  doc   ${document.detected} ${document.contentType} ${document.bytes}b  ${url.split("/").pop()}`);
    }

    console.log(`\nDry run: ${images} images and ${documents} documents sampled, nothing written.`);
    console.log(`Would rewrite ${rows.length} articles across ${orgUrls.size} files.`);
    return;
  }

  // ---- apply --------------------------------------------------------------
  const sliced = options.slice ? rows.filter((_, index) => index % options.slice![1] === options.slice![0]) : rows;
  const queue = sliced.slice(0, options.limit ?? sliced.length);
  const bytes = new Map<string, Buffer>();
  const documents = new Map<string, string>();
  let updated = 0;
  let stored = 0;
  let failures = 0;

  async function fetchBytes(url: string): Promise<Buffer | null> {
    const cached = bytes.get(url);
    if (cached) return cached;
    const result = await downloadRemote(url, { gate, cap: MAX_DOCUMENT_BYTES, label: url.split("/").pop() });
    if (!result.ok) {
      console.error(`      skip  ${result.kind}  ${url.split("/").pop()}`);
      return null;
    }
    bytes.set(url, result.bytes);
    return result.bytes;
  }

  async function documentUrl(url: string): Promise<string | null> {
    const cached = documents.get(url);
    if (cached) return cached;
    const body = await fetchBytes(url);
    if (!body) return null;
    let document;
    try {
      document = ingestDocument({ bytes: body, sourceUrl: url });
    } catch (error) {
      // One dead link — a 404 answered with an HTML page, or a URL the regex
      // invented out of surrounding text — must not abandon the whole article.
      console.error(`      skip  ${error instanceof Error ? error.message : String(error)}  ${url.split("/").pop()}`);
      return null;
    }
    const report = await publishObjects([{ key: document.key, body, contentType: document.contentType }], store);
    stored += report.uploaded.length;
    documents.set(url, document.url);
    return document.url;
  }

  for (const row of queue) {
    const content = row.content ?? "";
    const slug = slugify(row.slug);
    if (!slug) {
      state.failed[row.id] = { slug: row.slug, kind: "slug", detail: "empty after normalisation", at: new Date().toISOString() };
      failures += 1;
      continue;
    }

    try {
      let next = content;
      let imageCount = 0;
      let documentCount = 0;

      // Images: one object per (article, image), because the key embeds the slug.
      for (const tag of [...content.matchAll(/<img\b[^>]*>/gi)].map((match) => match[0])) {
        const source = imageSource(tag);
        if (!source || !OLD_HOST.test(source)) continue;

        const body = await fetchBytes(source);
        if (!body) continue;

        try {
          const { objects, manifest } = await ingestImage({
            bytes: body,
            alt: attribute(tag, "alt") || "article image",
            target: { kind: "article-inline", slug },
            failOn: "none",
          });
          const report = await publishObjects(objects, store);
          stored += report.uploaded.length;
          next = next.split(tag).join(cleanImageTag(mediaUrl(articleInlineKey(slug, manifest.sha1)), tag));
          imageCount += 1;
        } catch (error) {
          console.error(`      image failed  ${error instanceof Error ? error.message : String(error)}  ${source.split("/").pop()}`);
        }
      }

      // Everything else that points at the old host: attachments, videos, and any
      // URL that survived the image rewrite (a link that wraps an image, for one).
      for (const url of [...new Set([...next.matchAll(URL_PATTERN)].map((match) => match[0]))]) {
        if (!OLD_HOST.test(url)) continue;
        const mapped = await documentUrl(url);
        if (!mapped) continue;
        next = next.split(url).join(mapped);
        documentCount += 1;
      }

      if (next === content) continue;

      // The optimistic guard cannot ride in the filter: a 60 KB article in the
      // query string is rejected outright. Re-read the row instead, so a manual
      // edit in the last few seconds is still noticed, then write by id.
      const { data: current } = await supabase.from("articles").select("content").eq("id", row.id).maybeSingle();
      if (!current || (current.content ?? "") !== content) {
        state.failed[row.id] = { slug: row.slug, kind: "row-changed", detail: "content differed at update time", at: new Date().toISOString() };
        failures += 1;
        continue;
      }

      const { error } = await supabase.from("articles").update({ content: next }).eq("id", row.id);

      if (error) {
        state.failed[row.id] = { slug: row.slug, kind: "update", detail: error.message, at: new Date().toISOString() };
        failures += 1;
        continue;
      }

      state.done[row.id] = { images: imageCount, documents: documentCount, at: new Date().toISOString() };
      delete state.failed[row.id];
      updated += 1;
      saveState(state);

      if (updated % 10 === 0) {
        console.log(`  ${updated}/${queue.length} articles  |  ${stored} files stored  |  ${failures} failed`);
      }
  
    } catch (error) {
      // One bad object must not end a 393-article run. Anything already
      // published stays published — the key is content-addressed, so the
      // retry overwrites rather than duplicates — and the row is left as it
      // was, which means the next pass picks it up.
      const detail = error instanceof Error ? error.message : String(error);
      state.failed[row.id] = { slug: row.slug, kind: "exception", detail, at: new Date().toISOString() };
      failures += 1;
      saveState(state);
      console.error(`      article failed  ${detail}  ${row.slug.slice(0, 50)}`);
    }
  }

  saveState(state);
  console.log(`\nDONE  ${updated} articles rewritten  |  ${stored} files stored  |  ${failures} failed`);
  if (failures) console.log(`Failures: ${STATE_FILE}`);
}

main().catch((error) => {
  console.error(`\nmigrate-body failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
