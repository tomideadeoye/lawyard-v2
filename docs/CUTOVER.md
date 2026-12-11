# Moving Lawyard off WordPress

**Status: planned — blocked on media, not on people.** The November 2026 decision
to stay on WordPress was taken on the assumption that the newsroom needed the
WordPress editor. On 2026-11-24 Tobi confirmed nobody edits in WordPress:
publishing arrives through Slack review and automations that POST to the
WordPress REST API. That removes the editorial objection, so the cutover is the
plan again — and the remaining blocker is media (see below), not tooling.

The work is planned as two machine-readable task files, so it can be sized and
resumed without re-deriving anything:

- `docs/plans/media-storage.jsonl` — 27 tasks: move every media reference off
  `www.lawyard.org`, derivatives on write, 12-month redirect tail. **Runs first;
  nothing else can flip until the zero-reference gate is green.**
- `docs/plans/wordpress-cutover.jsonl` — 27 tasks: URL corpus and 301 map,
  restored news routes, taxonomy, comments/users, SEO continuity, moving the
  publish target off WordPress, preview host, rollback rehearsal, flip, 72-hour
  watch and a dated WordPress retirement.

- `docs/plans/merge-hosts.jsonl` — 24 tasks: fold `directory.lawyard.org` into
  `www.lawyard.org` once the cutover is stable — one origin, one session, one
  sitemap, a permanent 301, and a decision on the five paths the two trees
  currently share (`/`, `/about`, `/insights`, `/legislations`, `/search`).
  **Blocked on the cutover by design:** `www` is WordPress until then.

Each line is a JSON record with `id`, `phase`, `why`, `steps`, `acceptance`,
`effort`, `risk`, `owner`, `depends_on` and `rollback`; filter with
`jq -c 'select(.type=="task" and .phase=="2-migrate")'`.

Everything needed to point `www.lawyard.org` at this application and retire the
WordPress install. Written to be followed in order; each section says what
breaks if it is skipped.

**Current state:** this application serves `directory.lawyard.org` only.
`www.lawyard.org` is WordPress on Bluehost and remains the editorial source and
the news site. The news front end that was built here has been removed; corporate
posts are still sold and reviewed in this app and published to WordPress.

---

## 0. Run it locally first

```bash
pnpm install
pnpm dev
```

| What you want | URL |
|---|---|
| The directory | http://localhost:3000 |
| A directory route directly | http://127.0.0.1:3000/search |

The middleware rewrites any request whose host starts with `localhost` to
`/directory`, so plain `localhost` shows the marketplace. `127.0.0.1` bypasses
that rewrite and serves the same routes at their unprefixed paths.

`pnpm dev` reads `.env.local`, which points at the **production** Supabase
project and the live Paystack keys. Anything you submit locally writes to real
data. For a safe sandbox, create a second Supabase project and swap the three
`NEXT_PUBLIC_SUPABASE_*` / `SUPABASE_SERVICE_ROLE_KEY` values.

---

## 1. Media: the blocker nobody notices until flip day

**9,553 of 9,554 published covers are hotlinked from
`https://www.lawyard.org/wp-content/uploads/...`.** They work today because
WordPress is still serving them. The moment the domain moves, every one of those
images 404s.

Do this before anything else:

**Measured 2026-12-06** from the WordPress REST API (`/wp/v2/media`, 59 pages of
100). This is a floor, not a total — 2,061 of the 5,899 items carry no
`media_details.filesize`.

| | |
|---|---|
| Media items | 5,899 (5,535 images, 364 files) |
| Bytes with a stored size | 705,627,215 (657 MB) |
| Items with no stored size | 2,061 |
| Mean size of measured items | 117 KB |
| Largest | 26 MB MP4, then four 20–24 MB judgment PDFs |
| By extension | jpg 286 MB · pdf 175 MB · png 133 MB · jpeg 26 MB · mp4 26 MB · webp 22 MB |

Budget the R2 bucket at **1.5 GB** for originals: the measured floor plus a
50–100% allowance for the unmeasured PDFs and videos, which are the big ones.
WordPress also generated 4–6 resized variants per image, so the Bluehost
`wp-content/uploads` directory on disk is materially larger than any number
above. Exact bytes are known only once the transfer runs; the copy step reports
them.

1. Mirror the uploads directory to durable storage — **Cloudflare R2 behind
   `media.lawyard.org`** (PD-025), with paid and entitlement files kept in
   Supabase private buckets.
2. Rewrite every `featured_image` (and any inline `<img src>` inside article
   `content`) to the new host. **Ad creatives count too** — the seeded
   `ad_slots.image_url` values point at the same WordPress uploads.
3. Keep the old `wp-content/uploads/**` paths answering for at least 12 months
   via a redirect rule, so external backlinks and social embeds do not rot.

### Path convention and the pilot, done 2026-12-06

`lib/media-paths.ts` is the only place a key is built; it validates the owner id
and the content hash and is covered by `lib/media-paths.test.ts`.
`docs/ARCHITECTURE.md` documents the convention and `lib/images.ts` re-exports
the URL helpers so no rendering code hand-writes a path. `next.config.js`
`images.remotePatterns` now allows `media.lawyard.org`, so a cover can use
`next/image` the day it moves.

The three ad creatives were the pilot — smallest set, live revenue, and they
break first. Each pair of rows that shared an image now shares the same content
hash, so the duplicate is visible in the path:

| Slot | Key | Size |
|---|---|---|
| `article-after` | `ads/da31a6c8-…/creative-f439e7aa…webp` | 499×620, 55 KB |
| `article-before` | `ads/bac8d88b-…/creative-f439e7aa…webp` | 499×620, 55 KB |
| `footer-banner` | `ads/70777982-…/creative-8ee4f594…webp` | 1024×127, 6 KB |

- Source JPEG → WebP at q82; intrinsic dimensions preserved in `image_width` /
  `image_height`, so no layout shift.
- Verified: each URL returns `200 image/webp` from `media.lawyard.org`, and
  `select count(*) from ad_slots where image_url like '%lawyard.org/wp-content%'`
  is **0**.
- Rollback — the WordPress originals are still live; re-point `image_url` by id
  if a creative looks wrong:

  ```
  da31a6c8-49f3-4705-aafc-abd49b130ba3  https://www.lawyard.org/wp-content/uploads/2021/03/IMG-20250910-WA0025.jpg
  bac8d88b-5be6-4cec-b250-95abd5afb8f4  https://www.lawyard.org/wp-content/uploads/2021/03/IMG-20250910-WA0025.jpg
  70777982-8641-4435-b3d2-83b6abbfbbff  https://www.lawyard.org/wp-content/uploads/2021/03/End-Advertisement-1024x127.jpg
  ```
- **The hotlink door is closed** (remaining half of `M2.1`): `/admin/ads` now
  takes a file, ingests it as `ads/<ad-id>/creative-<sha1>.webp` and sets the
  row's URL, dimensions and alt from the manifest. A pasted
  `lawyard.org/wp-content` URL is refused on both create and update with a
  visible banner. Creating a slot by upload generates the row id first, then
  keys the object by it, so a slot never exists without a usable creative.
- **The ads admin had never been able to write.** `ad_slots` carried
  `FOR ALL TO authenticated USING (auth.role() = 'service_role')`, which can
  never be true: a JWT that reaches the policy is `authenticated`, and
  `service_role` bypasses RLS instead of passing through it. Every create,
  edit, pause and delete failed as an RLS violation that logged as `{}` — the
  page just re-rendered unchanged. The three seed rows exist only because the
  migration ran as the table owner. Fixed in
  `20261207000002_ad_slots_admin_write.sql`, which replaces the policy with the
  same `profiles.role = 'admin'` test every other table uses, and lets an admin
  see paused and out-of-window creatives (the old read policy hid them from the
  dashboard that manages them).
- **Proven through the UI, not just compiled** (2026-12-07): with a minted
  admin session, upload → create wrote row `7f711fd1…` with `700×300` taken
  from the manifest and served `200 image/webp`; replace → `400×400`, new hash,
  alt updated; a `wp-content` URL in the edit form redirected to
  `?blocked=hotlink` with the banner and left the row unchanged; pausing the
  slot removed it from the anonymous read while it stayed visible to the admin.
  The test row and its objects were then deleted — the bucket is back to the
  three live creatives.
- **One tradeoff to know:** create-by-upload stores the objects before the row
  is inserted, so a failed insert leaves an orphan object under a generated id.
  Content-addressed keys make that ~1KB of dead weight, not a wrong image. The
  first attempt at this, made before the RLS fix, left exactly such an orphan
  (`ads/e7de5efa…`), which is how the leak was noticed.

### Article covers (`M2.2`), done 2026-12-07

**Zero articles point at the WordPress host.** 9,755 covers moved to
`media.lawyard.org` — 9,722 published and 33 not, because a draft published later
would 404. The bucket holds **29,265 objects / 772 MB**: three derivatives per
cover, content-addressed where the format allows.

`scripts/migrate-media.ts` is the operation, not a one-shot:

- **Selection is the state.** Rows are chosen by `featured_image like
  'https://www.lawyard.org%'`, so a finished row drops out of the next run's
  selection by definition. `data/media-migration/state.json` records what was
  done and why anything failed; both are safe to delete, because the database is
  the real ledger.
- **Grouped by source URL.** 9,755 rows shared 4,538 distinct images. Each URL is
  downloaded once; the derivatives are encoded once and re-keyed per slug, so a
  duplicate costs a HEAD and a row update, not another encode or download.
- **Idempotent writes.** Every derivative is HEADed before it is PUT, so a
  restart writes nothing twice. The row update is conditional on the row still
  holding the URL that was read — a manual edit during the run wins.
- **Throttled for Bluehost, overlapped for us.** Request *starts* are capped at
  5/s, but three downloads are in flight at once: a cover takes ~2.4s to arrive,
  so a strictly sequential loop runs at 0.4 URLs/s and the whole job at ~3 hours.
- **Failures are itemised, never swallowed**: HTTP status, truncated transfer,
  non-image bytes, decode errors, empty slug, or a row that changed under it.
- **Rollback:** `media_migration_backup` holds `id, slug, featured_image,
  content` as they were before the run (11,689 rows, ~40 MB). Restore
  `featured_image` from it by id; the WordPress originals stay live until `M4.2`.

Four passes were needed, and each pass found a different failure:

| Pass | Rate | Result | What it taught |
|---|---|---|---|
| 1 | 5/s | 8,802 moved, 962 recorded | Bluehost resets connections under sustained load; the failures were throttling, not missing files (24 sampled failed URLs all returned 200) |
| 2 | 2/s | 9,684 moved, 71 recorded | `VipsJpeg: premature end of JPEG image` — truncated transfers were being read as corrupt images |
| 3 | 1/s | 9,732 moved, 23 recorded | 48 recovered once a short body became a retry instead of a decode error |
| 4 | 1/s | **9,755 moved, 0 remaining** | 22 rows needed a lenient decode; 1 BMP needed a format conversion |

Two decisions inside it are worth remembering:

- **GIF and BMP are now accepted** by the magic-byte gate (65 GIF covers, one
  BMP). Both are raster formats that decode to pixels; the derivatives are WebP,
  so an animation becomes its first frame. SVG stays refused.
- **22 covers are truncated on the old host** — the JPEG ends before its
  end-of-image marker. They render in a browser today, so `ingestImage` takes a
  `failOn: "none"` option and the migration retries leniently, recording that it
  did. A strict decoder would have made the migration the moment those images
  disappeared.
- **`Portrait.bmp` is 32-bit**, which libvips cannot read at all. ImageMagick
  converted it to PNG (`scripts/repair-bmp.ts` does the ingest and the row
  update); it is one file, so a general ImageMagick dependency was not worth
  adding to the pipeline.

**Verification:** a random sample of 25 migrated covers all return
`200 image/webp`; the lenient and converted cases decode at their source
dimensions (427×329 and 732×976); a live article page on `preview.lawyard.org`
renders its cover from the media origin.

**Still on the old host by choice:** 3 covers live on Supabase Storage, not
WordPress. They keep working until `M2.4` moves profile, firm and listing assets.


A migration script should be idempotent and report counts before/after; treat any
remaining `www.lawyard.org` image reference as a release blocker:

```sql
select count(*) from articles
where status = 'published' and featured_image like 'https://www.lawyard.org%';
-- must be 0 before cutover

select count(*) from ad_slots
where image_url like 'https://www.lawyard.org%';
-- must be 0 before cutover, or the sold banners break with the news site
```

---

## 1a. The `lawyard.org` Cloudflare zone

`media.lawyard.org` cannot be bound to the R2 bucket until `lawyard.org` is a
zone on Cloudflare, so the zone had to be created before the media work could
start. Created **2026-12-06**, Free plan, account `lawyardmtc@gmail.com`.
Nameservers assigned: **`nicole.ns.cloudflare.com`** and
**`oswald.ns.cloudflare.com`**. **Changed at the registrar on 2026-12-06** via
Bluehost → Domains → `lawyard.org` → Nameservers; Bluehost now reports
`not using default nameservers`. Cloudflare's two servers answer authoritatively
for every record; the public resolvers took roughly 45 minutes to agree, and
the zone flipped to **Active** at 16:00 local. `1.1.1.1` briefly held a negative
cache for `media.lawyard.org` after the bind — it clears on the SOA minimum TTL.
No record changed in the switch — all are `DNS only` — so traffic paths were
identical either side of it.

**`media.lawyard.org` was bound to the `media-lawyard` bucket the same
afternoon**, once the zone turned Active: R2 → bucket → Settings → Custom Domains
→ `media.lawyard.org` → Connect domain. Cloudflare wrote the record itself:
`media` → bucket, **proxied**. Verified end to end — a test object uploaded over
the S3 API returned `200` with the exact bytes at
`https://media.lawyard.org/_health/origin-check.txt`; after deleting it the same
URL returns `404`, and the bucket lists zero objects again.

> `media` is therefore the **one proxied record in the zone** and must stay that
> way: an R2 custom domain only serves through Cloudflare's edge. The other
> records remain grey, and the reason is unchanged — mail and cPanel do not
> speak HTTP on 443.

The zone is built as a **byte-for-byte DNS mirror of Bluehost, all records DNS
only (grey cloud)**. Nothing is proxied, so the nameserver change is a pure
control-plane move with no change to how requests are served: no Cloudflare SSL
mode to break, no origin redirect loop, no new IP seen by mail clients. Only once
traffic has been served successfully for a while should anything be turned
orange.

Records at activation time — 39 total, all DNS only:

| Name | Type | Value |
|---|---|---|
| `lawyard.org` | A | 162.241.218.79 (Bluehost, WordPress) |
| `lawyard.org` | MX | smtp.google.com, priority 1 |
| `lawyard.org` | TXT | SPF (`zohomail`, `ip4:162.241.218.79`, `websitewelcome`), zoho-verification, brevo-code, google-site-verification |
| `www` | CNAME | lawyard.org |
| `directory` | CNAME | cname.vercel-dns.com |
| `preview` | CNAME | cname.vercel-dns.com |
| `mail`, `webdisk`, `whm`, `autodiscover`, `autoconfig`, `cpcalendars`, `cpcontacts`, `admin`, `api`, `portal` | A | Bluehost / droplet IPs as scanned |
| `cpanel`, `ftp`, `webmail` | CNAME | lawyard.org |
| `brevo1._domainkey`, `brevo2._domainkey` | CNAME | Brevo DKIM |
| `zmail._domainkey`, `default._domainkey` | TXT | DKIM public keys |
| `_dmarc` | TXT | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` |
| `_caldav(s)`, `_carddav(s)`, `_autodiscover` | SRV + TXT | cPanel/Bluehost discovery |

**Why DNS only matters for mail:** Cloudflare's proxy only handles HTTP/HTTPS on
its own ports. A proxied `mail` record makes IMAP/SMTP unreachable, and a proxied
DKIM CNAME breaks signing outright. The `directory` and `preview` records must be
grey too, because Vercel terminates TLS for those hostnames itself.

**Activation order (only step 2 touches live traffic):**

1. Zone built and diffed against `dig` — done 2026-12-06. 39 records, all
   `DNS only`. `directory` and `preview` had to be added by hand; Cloudflare's
   scan missed them.
2. At the registrar (Bluehost → Domains → `lawyard.org` → Nameservers) replace
   `ns1/ns2.bluehost.com` with the two Cloudflare names above. **Done
   2026-12-06.**
3. Verify before telling anyone it worked: `dig @nicole.ns.cloudflare.com` for
   apex, `www`, `directory`, `preview`, MX, the SPF TXT, both DKIM TXT records
   and `_dmarc`; then send and receive one real email.
4. Only then bind `media.lawyard.org` to the `media-lawyard` bucket. **Done
   2026-12-06 16:01**, verified with a real object upload and a `404` after
   deleting it.

**From activation onward, DNS is edited at Cloudflare, not in cPanel.** Any
record Bluehost writes later — a new mailbox, a subdomain, an addon domain —
lands in a zone nobody reads: cPanel will report success and nothing will happen.
Every hostname change after this point goes through the Cloudflare dashboard.

Rollback: put the Bluehost nameservers back. Nothing else in the zone has to be
undone.

**Note:** the zone was created on the `lawyardmtc@gmail.com` account and cannot
be transferred to another Cloudflare account — R2 buckets cannot move between
accounts either. Tobi and `tsadebowale@gmail.com` are members as Super
Administrators so the account is not single-person.

---

## 2. SEO

| Item | Where | Notes |
|---|---|---|
| Sitemap | `/sitemap.xml` | Host-aware: middleware rewrites the news host to `app/sitemap-news.xml/route.ts` (every published article, rebuilt hourly) and leaves `directory.lawyard.org` on `app/sitemap.ts` |
| Robots | `/robots.txt` | Same split: `app/robots-news.txt/route.ts` for `www`, `app/robots.ts` for the directory, full disallow on preview |
| Canonicals | `app/(main)/insights/[slug]` metadata | Emits `https://www.lawyard.org/insights/<slug>`; the apex 308s to `www` in middleware |
| Structured data | Article JSON-LD | `NewsArticle` with headline, datePublished, author, image, publisher |
| Feed | `/feed.xml` | Every item links to `www` |
| OG/Twitter cards | root layout metadata | Confirm it matches `www` |

**Redirect map — implemented, do not remove.** The WordPress surface is wider
than the posts: it included early permalink shapes, a statute shop, tag and
author archives, and a membership plugin.

| WordPress | New | Implemented in |
|---|---|---|
| `/news/<slug>` | `/insights/<slug>` | `app/news/[slug]/route.ts` — exact slug, then normalised (`₦` slugs), then `article_slug_aliases` |
| `/blog-articles/<slug>` | `/news/<slug>` → `/insights/<slug>` | `next.config.js` |
| `/<category>/<slug>` (`blog`, `events`, `features`, `judgements`, `legal-articles`, `legal-advice`, `lawyard-journal`, `lawyard-spotlight`, `opinions`, `downloads`, `cases`) | `/news/<slug>` | `next.config.js` |
| `/YYYY/MM/DD/<slug>`, `/YYYY/MM/<slug>` | `/news/<slug>` | `next.config.js` |
| `/product/<slug>` | `/legislations/<slug>`, else `/legislations` | `app/product/[slug]/route.ts` |
| `/product-category/*`, `/product-tag/*` | `/legislations` | `next.config.js` |
| `/tag/*` | `/insights` | `next.config.js` |
| `/author/*` | `/insights` | `next.config.js` |
| `/feed`, `/rss`, `/comments/feed` | `/feed.xml` | `next.config.js` |
| `/sitemap_index.xml`, `/wp-sitemap.xml` | `/sitemap.xml` | `next.config.js` |
| `/lawyard-tv`, `/lawyard-podcasts`, `/lawyard-spotlight` | `/tv`, `/podcasts`, `/insights` | `next.config.js` |
| `/membership-account/*`, `/my-account`, `/register`, `/password-reset` | `/login` (which forwards to the directory) | `next.config.js` |
| `/privacy-policy`, `/terms-and-conditions` | `directory.lawyard.org/privacy`, `/terms` | `next.config.js` |
| `/wp-admin/*`, `/wp-login.php`, `/xmlrpc.php` | `/` | `next.config.js` |

Unknown slugs answer 404 rather than redirecting to the homepage: a soft 404
teaches Google to keep re-crawling a URL that will never exist again.

**Search Console, day of cutover:**

1. Add `www.lawyard.org` as a property in the new Google Search Console (verify
   by DNS TXT, not the old WordPress file).
2. Submit the new sitemap.
3. Use **Change of Address** only if you also move to a different hostname; for a
   same-domain replatform, keep the URLs and rely on the 301s.
4. Watch Coverage → "Not found (404)" for two weeks.

---

## 3. Payments (Paystack)

- **Webhook URL must move**: the dashboard currently posts to the WordPress-era
  endpoint. Set it to `https://www.lawyard.org/api/webhooks/paystack` before the
  cutover, and keep the old one configured until the DNS flip is verified.
- **Callback/redirect URLs**: any hardcoded `directory.lawyard.org` in Paystack
  settings or in-app return paths must accept both hosts during the transition.
- **Verify the secret**: `PAYSTACK_SECRET_KEY` in Vercel must be the live key, and
  the webhook HMAC check (`x-paystack-signature`, SHA-512) must pass in
  production. Test with a live ₦100 transaction and confirm the `transactions`
  row is written and the receipt email sends.
- **Reconcile after go-live**: compare Paystack dashboard totals against
  `transactions` for the cutover day. Mismatch means webhooks were delivered to
  the old host.
- **Keep the same `reference` scheme** (`generatePaymentReference`) so historical
  references never collide.

---

## 4. Hosting and DNS

The application runs on Vercel; WordPress is on Bluehost.

**Cloudflare is the DNS provider** (registered at `nicole`/`oswald.ns.cloudflare.com`),
and it stays the DNS provider — the zone holds mail records and the R2 binding for
`media.lawyard.org`, so moving nameservers would be a second, unrelated migration.

| Record | Value | Proxy |
|---|---|---|
| `lawyard.org` (apex) | CNAME `375fad68b69ea529.vercel-dns-017.com` (Vercel flattens at the apex) | DNS only |
| `www` | CNAME `375fad68b69ea529.vercel-dns-017.com` | DNS only |
| `media` | R2 bucket `media-lawyard` | **Proxied** — this one must stay orange |
| `directory`, `preview` | CNAME `cname.vercel-dns.com` | DNS only |
| `MX`, SPF, DKIM, DMARC, verification TXT | unchanged | DNS only |

`vercel domains verify lawyard.org` prints these exact values and is the source
of truth if Vercel reissues them.

**Email is the trap.** Do not touch a single mail record. `MX` is
`smtp.google.com`, SPF carries Zoho and Bluehost, and DKIM lives on
`brevo1._domainkey` / `brevo2._domainkey`. Verify before and after with
`dig MX lawyard.org` and `dig TXT lawyard.org`; if mail stops, the DNS edit was
too wide.

**Set TTL to the minimum a day before** (Cloudflare "Auto" is 300s) so a rollback
resolves in five minutes rather than an hour.

**Redirects:** `/directory` paths must keep working. On the news host,
`/directory/*` redirects to `directory.lawyard.org/*` — the account live

---

## 5. Email and auth

- Supabase Auth sends through the Send Email hook at
  `/api/auth/hook` (Brevo). The hook and the templates must reference the **new**
  host, and the Supabase project's Site URL / redirect allow-list must include
  `https://www.lawyard.org/**` **before** the flip, or confirmation links break
  for everyone signing up on day one.
- Brevo: verify the sending domain for the new host (SPF/DKIM), otherwise
  transactional mail lands in spam after DNS moves.
- Re-test the full flow after cutover: signup → confirmation → login → password
  reset, on a phone and a desktop.

---

## 6. Retiring WordPress

1. Freeze editing in WordPress at cutover time (announce it to the editors).
2. Take a final content export: `wp-json/wp/v2/posts` in pages, plus the uploads
   directory. The import script used for the pilot lives in git history —
   restore it before starting, or write a fresh one against the export.
3. Keep the WordPress install **read-only and reachable** for 90 days — it is the
   rollback and the image archive (until section 1 is done).
4. After 90 days: export a final database dump, archive it, then decommission.
   Cancel the Bluehost *hosting* plan only after the DNS and mail records are
   proven stable; keep the domain registration.
5. Once editorial moves into the new system, keep the publish-to-WordPress path
   only as long as articles are still authored there. Corporate posts publish to
   WordPress today (`lib/wordpress.ts`); that integration is the last thing to
   retire.

---

## 7. Before you flip: definition of done

- [ ] No article body references `lawyard.org/wp-content`:
      `select count(*) from articles where content like '%lawyard.org/wp-content%'` = 0
- [ ] No cover or ad references the WordPress host
- [ ] `/sitemap.xml` on `www` returns XML with >11k URLs; `/robots.txt` points at it
- [ ] 20 sampled WordPress URLs 301 to the right new URL (`/news/`, `/blog-articles/`,
      `/product/`, `/tag/`, `/about/` shapes)
- [ ] `sharp` uploads work in production: one image POST returns a `media.lawyard.org` URL
- [ ] `R2_*` present in the Vercel production environment
- [ ] Paystack webhook delivers to the new host (one live test transaction)
- [ ] Confirmation / magic-link / reset emails arrive and sign in
- [ ] `MX`, SPF, DKIM, DMARC verified with `dig` after the DNS change
- [ ] Directory still reachable at `directory.lawyard.org` and on `/directory`
- [ ] Rollback rehearsed: pointing `www` back at Bluehost restores the old site
      within the TTL (Cloudflare "Auto" is 300s)

## 8. Rollback

Keep the old DNS answers recorded here before the change. A cutover is reversible
in minutes only if the previous A/CNAME values and the Bluehost install are still
intact — do not cancel hosting until the new site has run clean for two weeks.

---

## 9. Promoted — 11 December 2026

`www.lawyard.org` and `lawyard.org` now answer from this application. WordPress
is retired: nothing points at Bluehost any more, and the install stays reachable
only by IP until the hosting plan is cancelled (two weeks, see §8).

**DNS at Cloudflare, in two edits:**

| Record | Before | After |
|---|---|---|
| `lawyard.org` A | `162.241.218.79` (Bluehost) | `216.198.79.1` (Vercel) |
| `www` CNAME | `lawyard.org` | unchanged — follows the apex |

Nothing else in the zone was touched. `MX`, SPF, DKIM and verification TXT
records were checked before and after; `media` is still proxied to R2, and
`directory` and `preview` still point at `cname.vercel-dns.com`.

**Content, before the flip:**

- 9,755 covers moved to R2 (`M2.2`).
- 852 body images and 124 attachments moved to R2 (`M2.3`): **0 articles now
  reference `lawyard.org/wp-content`**, and `articles.featured_image` is clean.
  Two `[gallery]` shortcodes with malformed URL ids were replaced by the 21
  pictures they meant (`M2.6`).
- `www.lawyard.ng` references were left alone: that domain no longer resolves and
  those files are already broken on the old site.

**Verified after the flip:** `/news/<slug>/` resolves to the article (21 sampled
old URLs, all 200), `sitemap.xml` serves 11,432 URLs on `www`, `robots.txt`
points at it, the feed renders, `directory.lawyard.org` and `media.lawyard.org`
are unaffected, `x-robots-tag` is absent on `www` and present on preview hosts,
and an image upload through `/api/upload/corporate-posts` lands on R2.

**Still to do, in order:**

1. Submit `https://www.lawyard.org/sitemap.xml` in Search Console and watch
   Coverage → 404 for two weeks.
2. Point the Paystack webhook at `https://www.lawyard.org/api/webhooks/paystack`
   and run one live test transaction (§3).
3. Rotate the R2 secret (it appeared in a session transcript) before handing the
   Cloudflare account to Tobi.
4. Delete the `articles/cutover-check/` object left by the upload verification.
5. Cancel the Bluehost hosting plan after two clean weeks; keep the domain.
