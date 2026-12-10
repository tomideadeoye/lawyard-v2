/**
 * `M2.6` — the gallery shortcode.
 *
 * Two articles still carry `[gallery type="rectangular" ids="https://…jpg|,…"]`.
 * WordPress would not have rendered that either: the `ids` attribute wants
 * attachment numbers, and the import left URLs behind, so the shortcode shows up
 * as literal text above the article's tail. It is also the last place where body
 * content still points at the WordPress host.
 *
 * The pictures themselves are fine — twenty of them, all still served. So the
 * shortcode is replaced by what it always meant: a grid of images on our own
 * origin, each with alt text from its file name.
 *
 * Usage:
 *   pnpm media:migrate:gallery            # dry run
 *   pnpm media:migrate:gallery --apply
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient } from "@supabase/supabase-js";

import { ingestImage } from "../lib/media/ingest";
import { publishObjects, type ObjectStore } from "../lib/media/publish";
import { headObject, isConfigured, putObject } from "../lib/media/r2";
import { articleInlineKey, mediaUrl } from "../lib/media-paths";
import { createThrottle, downloadRemote } from "../lib/media/remote";
import { slugify } from "../lib/slug";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SHORTCODE = /\[gallery\b([^\]]*)\]/gi;

const store: ObjectStore = { head: headObject, put: putObject };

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

/** `ids="a|,b|,c"` — the import's separator, not WordPress's. */
function idsOf(attributes: string): string[] {
  const match = attributes.match(/ids=["']([^"']*)["']/i);
  if (!match) return [];
  return match[1]
    .split("|")
    .join(",")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => /^https?:\/\//i.test(value));
}

function altFromUrl(url: string): string {
  const name = decodeURIComponent(url.split("/").pop() ?? "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // A camera file name ("IMG 20210318 WA0031") says nothing; the article's
  // caption is a better description than machine noise.
  return /^(img|whatsapp image|\d|\s)/i.test(name) || name.length < 4 ? "Photograph from the event" : name;
}

function figure(src: string, alt: string): string {
  return (
    `<figure style="margin:0 0 1.25rem">` +
    `<img src="${src}" alt="${alt.replace(/"/g, "&quot;")}" loading="lazy" decoding="async" style="width:100%;height:auto;border-radius:0.5rem">` +
    `</figure>`
  );
}

async function main(): Promise<void> {
  loadEnv();
  const apply = process.argv.includes("--apply");
  if (!isConfigured()) throw new Error("R2_* is not configured; refusing to run");

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const gate = createThrottle(3);

  const { data, error } = await supabase.from("articles").select("id,slug,content").like("content", "%[gallery%");
  if (error) throw new Error(error.message);

  console.log(apply ? "MODE  apply" : "MODE  dry run (nothing is written)");

  for (const row of data ?? []) {
    const content = row.content ?? "";
    const slug = slugify(row.slug);
    let next = content;
    let placed = 0;
    let skipped = 0;

    for (const match of content.matchAll(SHORTCODE)) {
      const ids = idsOf(match[1] ?? "");
      if (!ids.length) continue;

      const blocks: string[] = [];
      for (const url of ids) {
        const download = await downloadRemote(url, { gate, cap: 40 * 1024 * 1024, label: url.split("/").pop() });
        if (!download.ok) {
          console.log(`  skip  ${download.kind}  ${url.split("/").pop()}`);
          skipped += 1;
          continue;
        }
        try {
          const { objects, manifest } = await ingestImage({
            bytes: download.bytes,
            alt: altFromUrl(url),
            target: { kind: "article-inline", slug },
            failOn: "none",
          });
          if (apply) await publishObjects(objects, store);
          blocks.push(figure(mediaUrl(articleInlineKey(slug, manifest.sha1)), altFromUrl(url)));
          placed += 1;
        } catch (failure) {
          console.log(`  skip  ${failure instanceof Error ? failure.message : String(failure)}  ${url.split("/").pop()}`);
          skipped += 1;
        }
      }

      // Two columns on a phone, three on a desktop — inline, because this HTML
      // is stored in the row and must not depend on a class name surviving a build.
      const gallery = blocks.length
        ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:0.75rem;margin:1.5rem 0">${blocks.join("")}</div>`
        : "";
      next = next.split(match[0]).join(gallery);
    }

    if (next === content) {
      console.log(`${row.slug} — nothing to change`);
      continue;
    }

    console.log(`${row.slug} — ${placed} images placed, ${skipped} skipped`);
    if (!apply) continue;

    const { data: current } = await supabase.from("articles").select("content").eq("id", row.id).maybeSingle();
    if (!current || (current.content ?? "") !== content) {
      console.log(`  row changed under us; skipped`);
      continue;
    }
    const { error: updateError } = await supabase.from("articles").update({ content: next }).eq("id", row.id);
    if (updateError) console.log(`  update failed: ${updateError.message}`);
  }
}

main().catch((error) => {
  console.error(`\nmigrate-gallery failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
