#!/usr/bin/env node
/**
 * Backfill `articles.featured_image` from the WordPress media library.
 *
 * Why this exists: the original importer cached media URLs in batches and wrote
 * NULL for every post in a batch whose media prefetch came back short or failed.
 * That produced whole-month holes (2020-04 .. 2021-02, 2026-11) and the news
 * front end renders a gradient placeholder for a NULL cover, so the newest page
 * looked image-less.
 *
 * What it does:
 *   1. read every published article whose featured_image is null
 *   2. resolve slug -> featured_media on WordPress, in batches
 *   3. resolve media id -> source_url, in batches
 *   4. PATCH only those rows, only that column
 *
 * Safe to re-run: a row that already has an image is never selected.
 *
 * Usage:
 *   node scripts/backfill-featured-images.mjs --dry-run
 *   node scripts/backfill-featured-images.mjs
 *   node scripts/backfill-featured-images.mjs --limit 20 --dry-run
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the
 * environment (both live in .env.local).
 */

const SB = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WP = process.env.WP_API_URL || 'https://www.lawyard.org/wp-json/wp/v2';
const UA = 'LawyardCoverBackfill/1.0 (+https://lawyard.org)';
// Media *listing* is not public on WordPress; a single media item is. The
// application password (already in .env.local) lets us resolve a batch in one
// request instead of one per cover.
const WP_AUTH =
  process.env.WP_USERNAME && process.env.WP_APP_PASSWORD
    ? `Basic ${Buffer.from(
        `${process.env.WP_USERNAME}:${process.env.WP_APP_PASSWORD.replace(/\s/g, '')}`
      ).toString('base64')}`
    : null;

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const limitArg = args.indexOf('--limit');
const limit = limitArg !== -1 ? Number(args[limitArg + 1]) : Infinity;

if (!SB || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const sbHeaders = { apikey: KEY, Authorization: `Bearer ${KEY}` };

async function sb(path, init = {}) {
  const res = await fetch(`${SB}/rest/v1/${path}`, {
    ...init,
    headers: { ...sbHeaders, ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`supabase ${res.status} ${path}: ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function wp(path, { auth = false } = {}) {
  const headers = { 'User-Agent': UA };
  if (auth && WP_AUTH) headers.Authorization = WP_AUTH;
  const res = await fetch(`${WP}/${path}`, { headers });
  if (!res.ok) throw new Error(`wordpress ${res.status} ${path}`);
  return res.json();
}

const chunk = (arr, n) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

async function main() {
  console.log(`reading imageless published articles${dryRun ? ' (dry run)' : ''}`);
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await sb(
      `articles?select=id,slug,created_at&status=eq.published&featured_image=is.null` +
        `&order=created_at.asc&limit=1000&offset=${offset}`
    );
    rows.push(...page);
    if (page.length < 1000) break;
  }
  const targets = rows.slice(0, limit === Infinity ? undefined : limit);
  console.log(`${rows.length} articles without a cover; processing ${targets.length}`);

  // slug -> featured_media id
  const mediaId = new Map();
  const batches = chunk(targets, 20);
  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    const slugs = batch.map((r) => r.slug).join(',');
    try {
      const posts = await wp(
        `posts?slug=${encodeURIComponent(slugs)}&_fields=slug,featured_media&per_page=${batch.length}`
      );
      for (const post of posts) {
        if (post.featured_media) mediaId.set(post.slug, post.featured_media);
      }
    } catch (error) {
      console.warn(`  batch ${i + 1}: ${error.message}`);
    }
    if (i % 10 === 0) console.log(`  resolved ${Math.min((i + 1) * 20, targets.length)}/${targets.length}`);
    await new Promise((r) => setTimeout(r, 120));
  }
  console.log(`wordpress knows a featured image for ${mediaId.size}/${targets.length}`);

  // media id -> url
  const urlById = new Map();
  const ids = [...new Set(mediaId.values())];
  for (const batch of chunk(ids, 100)) {
    let batchOk = false;
    try {
      const media = await wp(
        `media?include=${batch.join(',')}&per_page=${batch.length}&_fields=id,source_url`,
        { auth: true }
      );
      batchOk = true;
      for (const item of media) if (item.source_url) urlById.set(item.id, item.source_url);
    } catch (error) {
      console.warn(`  media batch: ${error.message}`);
    }
    // Only fall back to single requests when the batch itself failed. An id the
    // batch simply did not return is a deleted attachment — WordPress still
    // points at it from the post, but the file no longer exists, so chasing it
    // one request at a time only produces 404s.
    if (!batchOk) {
      for (const id of batch) {
        try {
          const item = await wp(`media/${id}?_fields=id,source_url`);
          if (item.source_url) urlById.set(id, item.source_url);
        } catch {
          /* deleted attachment */
        }
      }
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  console.log(`resolved ${urlById.size}/${ids.length} media urls`);

  const updates = [];
  const missing = [];
  for (const row of targets) {
    const url = urlById.get(mediaId.get(row.slug));
    if (url) updates.push({ id: row.id, slug: row.slug, url });
    else missing.push(row.slug);
  }
  console.log(`ready to update ${updates.length}; ${missing.length} have no image in wordpress`);

  if (dryRun) {
    console.log('sample:');
    for (const u of updates.slice(0, 5)) console.log(`  ${u.slug} -> ${u.url}`);
    console.log(`dry run: no rows written, ${missing.length} genuinely imageless`);
    return;
  }

  let done = 0;
  let failed = 0;
  for (const batch of chunk(updates, 10)) {
    await Promise.all(
      batch.map(async (u) => {
        try {
          await sb(`articles?id=eq.${u.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
            body: JSON.stringify({ featured_image: u.url }),
          });
          done++;
        } catch (error) {
          failed++;
          console.warn(`  ${u.slug}: ${error.message}`);
        }
      })
    );
    if (done % 100 < 10) console.log(`  updated ${done}/${updates.length}`);
  }

  console.log(`\nupdated ${done}, failed ${failed}, no image in wordpress ${missing.length}`);
  if (missing.length) {
    console.log('genuinely imageless (first 20):');
    for (const slug of missing.slice(0, 20)) console.log(`  ${slug}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
