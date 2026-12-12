# Lawyard Directory — Architecture

## Overview
Legal directory + legal media platform for Nigeria. Three hosts on a single Vercel deployment:
- **News site** (`www.lawyard.org`): Legal news, opinions, podcasts, TV, corporate posts, shop. Promoted from WordPress on 11 December 2026 — see `CUTOVER.md` §9.
- **Directory** (`directory.lawyard.org`): Searchable lawyer/chamber directory with subscriptions, payments, inquiries
- **Admin portal** (`/admin`): Content management, lawyer verification, transactions, coupons, settings

The apex `lawyard.org` 308s to `www`, which is the canonical host the search
index has held since the WordPress years.

## Tech Stack
| Layer | Technology |
|---|---|
| Framework | Next.js 16.2 (App Router, Turbopack) |
| Language | TypeScript 5.9, React 19.2 |
| Styling | Tailwind CSS 4.2, shadcn/ui, Radix UI |
| Database | Supabase PostgreSQL (project: `jayjejqjswxtksvwoqxp`) |
| Auth | Supabase Auth (email/password, magic link, Google OAuth, LinkedIn OIDC) |
| Payments | Paystack (NGN) |
| Email | Resend (transactional), Brevo (marketing/SMTP) |
| CAPTCHA | Cloudflare Turnstile |
| Rich text | Tiptap |
| Client state | TanStack Query |
| Chat/Ops | Slack webhooks + interactive buttons |

## Domain Architecture

One Vercel project (`lawyard-v2`) serves three public hosts. `middleware.ts` is
the only router — `vercel.json` carries the install/build command and cron
definitions, nothing else.

| Host | Serves | Notes |
|---|---|---|
| `www.lawyard.org` | the news site (`app/(main)/*`) | canonical; indexable |
| `lawyard.org` | 308 → `www` on every path | one canonical hostname, so articles are not split |
| `directory.lawyard.org` | `app/directory/*`, rewritten to the root | own robots/sitemap |
| `preview.lawyard.org` | the same build as `www` | `x-robots-tag: noindex` and a full-disallow `robots.txt` |
| `*.vercel.app` | the same build | `noindex` |

Three rules the middleware enforces, in order:

1. **Apex collapses to `www`** before anything else, so a link to
   `lawyard.org/insights/x` costs one hop, not two.
2. **Account surfaces belong to the directory.** `/login` and `/signup` on the
   news host redirect to `directory.lawyard.org`, and `/directory/*` on the news
   host redirects the same way — a session minted on the wrong cookie jar is a
   dead end.
3. **Search-engine files are per host.** `robots.txt` and `sitemap.xml` are
   rewritten to `app/robots-news.txt` / `app/sitemap-news.xml` on the news host
   and left to `app/robots.ts` / `app/sitemap.ts` on the directory. One build
   must not advertise the other site's archive.

### The legacy URL surface

WordPress owned this domain for fourteen years, so the old paths are handled
explicitly rather than left to 404. `next.config.js` holds the static map;
`app/news/[slug]/route.ts` and `app/product/[slug]/route.ts` resolve slugs
against the database. The full table lives in `CUTOVER.md` §2. Two details worth
knowing before touching them:

- `/news/<slug>` resolves three ways: the exact slug, the slug normalised the way
  media keys are (the `₦` mangling, D28), then `article_slug_aliases` — the 152
  renames WordPress recorded in `_wp_old_slug`.
- An unknown slug returns 404. A redirect to the homepage would be a soft 404
  and would teach Google to keep re-crawling a URL that will never exist.

## Article rendering

Article bodies are stored as editor HTML, and two rules hold everywhere they are rendered:

- **Sanitise on write, and again on read.** `lib/sanitize.ts` (`sanitizeRichHtml`) keeps only the tags the Tiptap editor can produce, limits URL schemes to `http`/`https`/`mailto`/`tel`, forces `rel="noopener noreferrer nofollow"` on links and drops the empty paragraphs the editor leaves behind. `lib/sanitize.test.ts` covers the cases that matter.
- **Render through `dangerouslySetInnerHTML`.** Passing stored HTML as a React child escapes it — a Corporate Post once printed its own markup to readers because of exactly that. `.prose` styling comes from `@tailwindcss/typography`, configured once in `app/globals.css`.

Assumptions this rests on: the only writer of `articles.content` is the Tiptap editor plus the WordPress importer, so an editor-shaped allowlist is sufficient; rows written before the guard are covered by the read-side pass, which is why no backfill migration was needed; and the footer/oversight of a paid post stays human — the sanitiser removes unsafe markup, it does not detect a false claim.

## Advertising

- Inventory is data: `ad_slots` holds placement, creative, destination, flight window and intrinsic image size; `/admin/ads` is the only editor.
- `components/ads/ad-slot.tsx` is a server component — it resolves the live creative (highest weight, inside its flight window) and renders nothing when there is none.
- Delivery is counted first-party: clicks through `/ads/click/[id]` (counted server-side, destination re-validated), impressions through a viewport beacon to `/api/ads/impression`. Both write to `ad_events` as a daily rollup via `record_ad_event`.
- AdSense stays authorised through `public/ads.txt` but is not wired into a page; see `docs/OPERATIONS.md` §1 for the decision.

## Media storage and path convention

Public media lives in one **Cloudflare R2 bucket** (`media-lawyard`, region WEUR)
served at **`https://media.lawyard.org`** through a proxied Cloudflare record.
Paid and entitlement-gated files do **not** go here — they stay in Supabase
private buckets and are handed out as short-lived signed URLs.

The convention is code, not prose: `lib/media-paths.ts` is the only place that
builds a key, and it validates its inputs. `lib/images.ts` re-exports the URL
helpers so rendering code never hand-writes a path.

| What | Key | Notes |
|---|---|---|
| Article cover, wide | `articles/<slug>/hero-1600.webp` | fixed width in the name |
| Article cover, card | `articles/<slug>/card-800.webp` | |
| Article cover, thumb | `articles/<slug>/thumb-400.webp` | |
| Image inside the body | `articles/<slug>/inline-<sha1>.webp` | content-addressed |
| Attachment linked from a body | `documents/<sha1>.<ext>` | PDF, Word, MP4 — moved as-is, never re-encoded |
| Ad creative | `ads/<ad-id>/creative-<sha1>.webp` | keyed by slot |
| Profile avatar | `profiles/<user-id>/avatar-320.webp` | one per user |
| Firm gallery | `firms/<firm-id>/gallery-<sha1>.webp` | many per firm |

**Uploads go through one pipeline** (`lib/media/`), not straight to a bucket:

1. `detect.ts` reads the magic bytes. `File.type` is a claim by the client; a
   renamed executable sent as `image/jpeg` is rejected here, and so is SVG — it
   is a document that can carry script, not a picture. GIF and BMP are accepted
   because the archive contains 65 GIF covers and one BMP; both flatten to
   pixels, and the derivatives are WebP, so an animated GIF becomes its first
   frame.
2. `ingest.ts` auto-orients, strips all metadata (EXIF, GPS, camera tags), and
   encodes WebP derivatives at the widths the key names. It returns a manifest —
   key, dimensions, byte size and variants — never a bare URL. `sharp` is loaded
   lazily, on first use: importing it at module scope made every page that
   re-exported an upload action pay for a native module, and turned a marketing
   page into a 500 when the binary was missing.
3. `publish.ts` HEADs each key first and skips what is already there, so a
   re-run of a migration writes the bytes once.
4. `r2.ts` is the writer: HEAD and PUT against R2, signed with SigV4. Two verbs,
   no SDK. The request timeout scales with the body — a flat 30 seconds is right
   for a 200 KB cover and wrong for the 23 MB judgments in the archive.

`POST /api/upload/corporate-posts` is the route that wires these together. It
requires an authenticated user, an `alt` description and an explicit `kind` plus
its owner (`slug`, `adId`, `userId` or `firmId`) — an upload that does not know
what it belongs to cannot be filed correctly. Verified against the live bucket
on 2026-12-07: a 700×300 PNG produced `hero-1600` / `card-800` / `thumb-400`
without upscaling, served `200 image/webp`, and a second identical POST reported
`uploaded: 0, skipped: 3, bytesWritten: 0`.

Rules that are cheap to follow now and expensive to break later:

- **Never a bare UUID as a filename.** The owner is in the directory name and the
  content hash is in the file name, so an object can be traced to its row and a
  duplicate recognised without downloading it.
- **The extension describes the bytes.** New writes are WebP, or the original
  container for a document. Nothing under `/wp-content/uploads` is referenced
  any more — the migration moved 852 body images and 124 attachments, and
  `select count(*) from articles where content like '%lawyard.org/wp-content%'`
  is the check that keeps it that way.
- **Do not reuse a slug for a different article.** Renaming orphans objects
  harmlessly; reusing one makes the old cover serve for a new story.
- **Dimensions travel with the row.** `ad_slots.image_width` / `image_height` and
  the `hero/card/thumb` widths exist so a page reserves space and does not shift
  as images land.

## Auth Flow
**4-hop Delayed Auth Chain** preserves user journey through signup:
1. `/directory/add-listing` → `/directory/signup?redirect=...&category=X`
2. `signup-form.tsx` builds callback with `window.location.origin`
3. `/directory/auth/callback` exchanges OAuth code, appends `?category=X`
4. Add-listing restores category from URL

**Auth client flavors:**
- Browser: `createBrowserClient()` — `'use client'` components
- Server: `createServerClient()` — server components, actions, handlers
- Service role: `createServiceRoleClient()` — bypass RLS, webhooks + admin

**Supabase Auth email webhook:** `/api/auth/send-email` (HMAC-SHA256 signed) handles magic link, confirmation, recovery emails via Brevo SMTP instead of Supabase built-in.

## External Services
| Service | Env Vars | Purpose |
|---------|----------|---------|
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | DB, Auth, Storage, Edge Functions |
| Paystack | `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | Nigerian payments |
| Resend | `RESEND_API_KEY` | Transactional emails |
| Brevo | `BREVO_API_KEY`, `BREVO_PROD/TEST_LIST_ID` | Marketing, SMTP |
| Slack | `SLACK_WEBHOOK_*`, `DIRECTORY_SLACK_SIGNING_SECRET` | Notifications, approvals |
| Cloudflare R2 | `R2_ACCOUNT_ID`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Public media (`media.lawyard.org`) |
| WordPress | `WP_API_URL`, `WP_USERNAME`, `WP_APP_PASSWORD` | **Retired 11 Dec 2026.** Kept in env only so the opt-in `PUBLISH_TO_WORDPRESS` mirror can be switched off cleanly; no page reads from it |
| Google OAuth | — (GC Console: Directory Signin project) | Social login |
| Turnstile | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | CAPTCHA |

## Database
37+ tables across: directory listings (`profiles`, `lawyers`, `chambers`, `specialties`), content (`articles`, `podcasts`), payments (`transactions`, `plans`, `coupons`), engagement (`bookmarks`, `reviews`, `inquiries`, `verifications`), newsletter (`subscribers`, `campaigns`), system (`app_settings`).

**Triggers:**

- `handle_new_user()` — `AFTER INSERT ON auth.users`. Creates profile row with full_name, first_name/last_name (parsed from full_name), avatar_url, and role (defaults to `'client'`). Fallback chain: `full_name` → `name` (Google OAuth) → `split_part(email, '@', 1)`. Not `SECURITY INVOKER` — runs as definer. ⚠️ Does not SET search_path; uses session default.

- `sync_profile_to_lawyer()` — `AFTER INSERT OR UPDATE ON profiles`. Syncs `full_name`, `phone`, `website`, `bio` to `lawyers` table WHERE `id = NEW.id`. **Role-gated:** only fires for `'lawyer'`/`'admin'` roles. Uses `public.lawyers` (fully qualified) to avoid search_path issues in auth trigger context.

- `sync_role_to_app_metadata()` — `AFTER INSERT OR UPDATE OF role ON profiles`. Puts `profiles.role` into `auth.users.raw_app_meta_data` so JWT includes the role claim. Uses `SECURITY DEFINER` with `SET search_path TO 'auth', 'public'`.

- `recalc_lawyer_rating()` — updates rating on review changes.

## Deployment
- **Platform:** Vercel (auto-deploy from GitHub pushes to `main`)
- **Package manager:** pnpm, with `node-linker=hoisted` in `.npmrc`
  - The hoisted layout is not cosmetic. pnpm's default symlinked store breaks two
    things on Vercel: function packaging rejects symlinked directories, and the
    tracer follows sharp's `.node` binary but not the libvips `.so` beside it, so
    the function ships and every upload fails with `ERR_DLOPEN_FAILED`. See
    `next.config.js` `outputFileTracingIncludes` for the other half of that fix.
- **Build:** `pnpm build`
- **Supabase Edge Function:** `publish-scheduled` — hourly cron, publishes scheduled corporate posts + auto-approves stale articles

## Key Env Notes
- `NEXT_PUBLIC_SITE_URL` — the **directory** origin (`https://directory.lawyard.org`). It drives canonical URLs, auth callbacks, email logo URLs and Slack links.
- `NEXT_PUBLIC_NEWS_URL` — the **news** origin (defaults to `https://www.lawyard.org`). Used by the feed, the news sitemap and the news robots file.
- `R2_ACCOUNT_ID` / `R2_ENDPOINT` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` — media writes. Absent, `isConfigured()` is false and uploads answer 503 rather than half-writing.
- Local: `http://localhost:3000` (`.env.local`)
- Production directory: `https://directory.lawyard.org`
- Production news: `https://www.lawyard.org`

## Google OAuth (Google Cloud Console)
- **Project:** Directory Signin
- **Client:** "Lawyard Directory" (Web application)
- **JS origins:** `http://localhost:3000`, `https://directory.lawyard.org`
- **Redirect URIs:** Supabase callback + `/directory/auth/callback` for both localhost and production

## Supabase Auth URL Config
- **Site URL:** `https://directory.lawyard.org`
- **Redirect URLs:** `http://localhost:3000/**`, `https://directory.lawyard.org/**`
