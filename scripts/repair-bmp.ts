/**
 * One-off repair: a 32-bit BMP that libvips cannot read.
 *
 * `Portrait.bmp` (732×976, Windows 3.x, 32-bit) is rejected by sharp with
 * "unsupported image format" — a real limitation of the decoder, not a corrupt
 * file. ImageMagick converts it to PNG, and this pushes that PNG through the
 * normal ingest + publish path so the article does not keep pointing at a
 * WordPress file that dies at cutover.
 *
 *   magick Portrait.bmp -depth 8 portrait-32bit.png
 *   node --experimental-strip-types --import ./scripts/ts-register.mjs scripts/repair-bmp.ts <png> <slug> <original-url>
 */

import { readFileSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

import { ingestImage } from "../lib/media/ingest";
import { publishObjects } from "../lib/media/publish";
import { headObject, putObject } from "../lib/media/r2";
import { articleCoverKey, mediaUrl, type CoverVariant } from "../lib/media-paths";

const [pngPath, slug, originalUrl] = process.argv.slice(2);
if (!pngPath || !slug || !originalUrl) throw new Error("usage: repair-bmp.ts <png> <slug> <original-url>");

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const equals = trimmed.indexOf("=");
  if (equals === -1) continue;
  const key = trimmed.slice(0, equals).trim();
  if (!process.env[key]) process.env[key] = trimmed.slice(equals + 1).trim().replace(/^"|"$/g, "");
}

const bytes = readFileSync(pngPath);
const { manifest, objects } = await ingestImage({
  bytes,
  declaredType: "image/png",
  alt: slug.replace(/-/g, " "),
  target: { kind: "article-cover", slug },
});

const report = await publishObjects(objects, { head: headObject, put: putObject });
const hero = manifest.variants[0];
const heroUrl = mediaUrl(articleCoverKey(slug, hero.variant as CoverVariant));

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const { data, error } = await supabase
  .from("articles")
  .update({ featured_image: heroUrl })
  .eq("slug", slug)
  .eq("featured_image", originalUrl)
  .select("id");

console.log(JSON.stringify({ source: `${manifest.width}x${manifest.height}`, hero: hero.key, uploaded: report.uploaded.length, updated: data, error }, null, 1));
