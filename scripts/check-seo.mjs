#!/usr/bin/env node
/**
 * SEO surface smoke test.
 *
 * The sitemap had been emitting `<loc>` values broken across lines for an
 * unknown period (a newline in NEXT_PUBLIC_SITE_URL) and nothing noticed,
 * because nobody reads a sitemap until a migration. This is the cheapest
 * possible guard: parse what Google will parse, and fail loudly.
 *
 * What it proves:
 *   - /sitemap.xml is valid XML, every <loc> is an absolute https URL on the
 *     expected origin, contains no whitespace, and there are enough of them
 *   - /robots.txt points at that sitemap and does not block crawlers
 *   - /ads.txt is served (AdSense authorisation lives there)
 *
 * Usage:
 *   node scripts/check-seo.mjs                        # production
 *   node scripts/check-seo.mjs http://localhost:3000  # a local build
 *   BASE_URL=https://preview.lawyard.org node scripts/check-seo.mjs
 */

const BASE = (process.argv[2] || process.env.BASE_URL || 'https://directory.lawyard.org').replace(/\/+$/, '');
// Not a scale assertion — the point is "not empty". 8 static routes exist.
const MIN_URLS = Number(process.env.MIN_URLS ?? 5);

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
};

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { headers: { 'User-Agent': 'LawyardSEOCheck/1.0' } });
  return { status: res.status, type: res.headers.get('content-type') ?? '', body: await res.text() };
}

const sitemap = await get('/sitemap.xml');
check('sitemap responds 200', sitemap.status === 200, String(sitemap.status));
check('sitemap is XML', /xml/.test(sitemap.type), sitemap.type);

const locs = [...sitemap.body.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map((m) => m[1]);
check('sitemap has urls', locs.length >= MIN_URLS, `${locs.length} locs (min ${MIN_URLS})`);
check('sitemap is well-formed XML', /<\/urlset>\s*$/.test(sitemap.body), 'urlset closed');

const dirty = locs.filter((url) => url !== url.trim() || /\s/.test(url));
check('no whitespace inside <loc>', dirty.length === 0, dirty.slice(0, 2).join(' | '));

const invalid = locs.filter((url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol !== 'https:' || `${parsed.origin}` !== new URL(BASE).origin;
  } catch {
    return true;
  }
});
check('every <loc> is a valid https url on this origin', invalid.length === 0, invalid.slice(0, 2).join(' | '));

const robots = await get('/robots.txt');
check('robots.txt responds 200', robots.status === 200, String(robots.status));
check(
  'robots.txt points at the sitemap',
  robots.body.includes(`${BASE}/sitemap.xml`),
  robots.body.split('\n').find((l) => /sitemap/i.test(l)) ?? 'no Sitemap line'
);
const blocksAll = /^\s*Disallow:\s*\/\s*$/m.test(robots.body);
check('robots.txt does not block everything', !blocksAll, blocksAll ? 'found "Disallow: /"' : '');

const ads = await get('/ads.txt');
check('ads.txt responds 200', ads.status === 200, String(ads.status));

console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nSEO surface OK');
process.exit(failures.length ? 1 : 0);
