# Changelog

> **GENERATED FILE — do not edit by hand.** Source of truth: `docs/data/changelog.json`.
> Regenerate: `pnpm run docs:render` · Gate: `pnpm run docs:check` · Graph: `pnpm run docs:graph`.
>
> One row per change. `date` and `type` are fields, not headings, so the same rows render here
> and appear as nodes in `docs/data/graph.json` — nothing is retyped into a second place.
> **Newest first.** Add an entry to the JSON; it lands under the right date by itself.

## 2026-12-12

### Added

- **Scrapers are refused before they reach a render**: The project was paused on a Hobby fair-use hold for CPU: 122,000 Alibaba and 26,000 China Unicom requests in one day against a few thousand views, every one of them a render because no public page could be cached. `lib/edge-guard.ts` now refuses the crawler agents that send no readers, requests with no user agent, and the networks that produced the noise, in middleware before any route work. The answer is a cached 403. Googlebot, Bingbot and every link-preview bot still pass, and robots.txt on both hosts names the same crawlers so a polite one never asks.
- **The app can leave its host**: The December hold took every deployment offline for thirty days, which is not a failure mode a business can keep. `next build` now emits a standalone server and `Dockerfile` turns it into an image any Node host can run: `fly.toml` (London, 1GB, cache volume) and `render.yaml` (free, Frankfurt) are written, `/api/health` gives a platform a liveness probe, and `docs/DEPLOY.md` carries the prices, the environment set and the Cloudflare steps. Verified by booting the standalone build locally: health 200, an article 200 for Chrome, 403 for Bytespider. One trap fixed on the way: Next traced the root to the home directory because lockfiles sit above this repo, nesting the whole build under `.next/standalone/Documents/GitHub/...`; `outputFileTracingRoot` pins it.

### Changed

- **Dollars stopped at the card rail**: Dollar transactions are not to be taken through Flutterwave, so the rule sits in the function that creates a charge: a USD request returns a refusal naming the invoice route before any network call, and no pending transaction row is written. The pricing page stops rendering the dollar button for the same reason — a CTA that always fails is worse than no CTA. A foreign firm is invoiced in dollars instead, which is the position until a rail that may charge them exists.

### Fixed

- **The reader is cached, so a crawl is no longer a render**: Every public page built its Supabase client from cookies(), which takes a route off the static path: a full render plus four database round trips per request. With eleven thousand indexed URLs re-crawled that became about a million invocations against some six thousand eight hundred real views. Public reads now use a client that touches no request state (lib/supabase/public.ts); the article, category, podcast and television routes revalidate every five minutes; the newest fifty articles and the seven navigation categories are prerendered, and any other slug renders on first visit and is cached from then on. Verified locally: an un-prerendered slug returned x-nextjs-cache MISS once, then HIT with s-maxage=300. lib/reader-cache.test.ts fails if a public page imports the session client again.

## 2026-12-11

### Added

- **A newsroom role, and a social card that exists**: The site went live on www, and the first thing it met was a staff writer who could not log in: WordPress login left with the old domain, and the new app only had admin, so writing meant also holding coupons, payouts and lawyer verification. A `writer` role now exists — writes and submits, publishes nothing — created only by invite and held in auth metadata, where the account cannot grant it to itself. Testing that path found a worse problem: a client account could set its own profile `role` to 'admin' and take a paid tier for free, so privilege moved off the editable column and a trigger refuses the write. In the same pass, `/og-image.png` was generated and committed — every page declared it as its social image and the file had never existed, so every share rendered a blank card.
- **A share of a story now shows the story**: Every article inherited one generic social image, so a link to any story rendered the same blank card with no headline — and the file it pointed at did not exist at all until today. Article pages now emit their own og/twitter tags: the article's hero image from media.lawyard.org, headline, plain-text description, published and modified times, section, and a canonical URL on www. A NewsArticle JSON-LD block carries the same facts for search. The site-wide card was also corrected from a 1200x1200 declaration for a 1200x630 file.

### Changed

- **What payment onboarding actually demands, written down**: Working the Flutterwave activation end to end produced rules that were not written anywhere: the trading name resolves from the CAC number and auto-fills the address and TIN; the business representative is verified separately from the directors, so a Lagos operator and an overseas director is a supported shape; identity runs through a Mono widget that keeps a per-person profile and cannot be edited once a value is saved, which makes test entry destructive; and address verification passes or fails on the exact string, down to a doubled letter in a street name. All of it now sits in the operations record, because the same three hours would otherwise be spent again by whoever inherits this.

## 2026-12-10

### Fixed

- **Invoices stopped asking for money to a fake account**: Invoice emails and PDFs carried a hard-coded 'Lawyard Publishing Ltd · GTBank · 0123456789'. The account number is a placeholder, and the company name was never confirmed against the register, yet both appeared on a document whose whole purpose is telling someone where to send money. The transfer block now renders only when the bank and account are configured, and the entity name comes from configuration too; with nothing set, an invoice simply carries no transfer instruction rather than an invented one.

## 2026-12-07

### Added

- **Both currencies convert through one stored rate**: The lawyer tiers are priced in dollars and charged in naira; the firm plan is priced in naira and a firm outside Nigeria pays the dollar equivalent. That needs one number in both directions, so the rate lives in `app_settings`, is editable from the admin settings screen, and is read on each render — a stale rate is a wrong charge. Empty means the sale is blocked, which is the honest state until Tobi picks the rate. The firm card now reads 'Per firm / year' rather than 'Per seat / year'.
- **A dollar card rail, and one grant path behind it**: Flutterwave is wired as the dollar side of the firm plan: initialise with our own reference, verify by reference, and a v3 webhook that compares `verif-hash` in constant time before it parses anything. It fails closed — no keys means the button is hidden and the endpoint answers 503. Only after re-verifying that the paid amount and currency match our transaction row does it grant. The grant itself now lives in one function used by both rails, because copies had drifted: a paid firm was written as `free` by one webhook and `enterprise` by the other, and any purchase set featured placement, which is a Premium entitlement.

### Fixed

- **The dollar rail was granting nothing, and saying it had**: Exercised end to end against a stub: pay $645.16, and the firm came out on free with one seat while the webhook answered 200. The chambers tier check constraint did not allow 'premium', and the grant ignored the error. The constraint now lists the tiers the product actually has, every grant checks its write and throws, and the same run shows a completed transaction, a firm on premium with 15 seats, an unchanged expiry on a duplicate delivery, and a 400 with the transaction marked failed when the amount does not match.

## 2026-12-06

### Added

- **Clients can attach documents when they reply**: A client replying through the emailed thread link can now attach a document too, so a conversation that starts with the draft does not stop being useful when the firm asks for the title or an ID. Same path as every other upload — signed URL, private bucket, side and chamber in the key — and the same inspection before a message is recorded. The chamber is resolved from the token rather than from anything the caller sends, so a reply can only ever put a file in the thread it already has. Emails to the firm name the count, never the files.
- **Firm replies carry attachments, and every upload is inspected**: Firms can answer with documents, through the same signed-upload path the client uses — the side is part of the storage key, so a client upload cannot be pointed at a firm folder and the other way round. Every file is now fetched and inspected before it is recorded, whichever side sent it: a PDF carrying JavaScript, a launch instruction, an embedded file, RichMedia or an XFA form is refused, an Office file carrying a macro project is refused, and bytes that contradict the extension are refused. Benign OpenAction entries are allowed, because they are how a normal scan sets its initial view. When CLOUDMERSIVE_API_KEY or CLAMAV_SCAN_URL is configured the file also goes to a scanner and scanner failure rejects the upload; without one only the structural pass runs, and the log says so.
- **Clients can attach documents to a firm inquiry**: A client asking a firm to draft a tenancy agreement needs to send the draft, the title and an ID, and the only way was "reply to this email" — the off-platform move the thread exists to prevent. The form now takes up to 5 files of 5MB (15MB per message) in PDF, Word, Excel, text or image. Files go from the browser straight to a private bucket through a single-path signed upload URL, since Vercel caps a server action body at 4.5MB; submit then checks each object exists at the right real size, so a client's claim about its own file is never trusted. Downloads are signed for 120 seconds once the firm's session or the client's token passes, and the bucket has no anon policy. Emails name the count, never the files. A daily cron clears unclaimed uploads and old threads' files.
- **docs/SCHEMA.md is generated from the database**: Column lists in prose rot on the first migration: the homepage asked for `podcasts.featured_image`, which never existed, and docs still referenced `articles.published_at`, which was replaced by `scheduled_date`. `scripts/schema-doc.mjs` reads PostgREST's OpenAPI document — the same contract the app queries — and renders all 37 tables with types, nullability, primary keys and foreign-key targets, plus a curated known-drift section. `--check` fails when the file is stale.
- **SEO surface smoke test — and the bug it found immediately**: `scripts/check-seo.mjs` (`pnpm check:seo`) parses the sitemap the way a crawler does: valid XML, every `<loc>` an absolute https URL on this origin, no whitespace inside a URL, enough entries, robots pointing at the same sitemap and not blocking everything, ads.txt served. First run caught `app/robots.ts` advertising `https://www.lawyard.org/sitemap.xml` — the WordPress sitemap — from the directory host, because the origin was hardcoded. Now derived from `NEXT_PUBLIC_SITE_URL`; host-aware robots is noted as a cutover task.
- **Published law firms appear in search**: `/search` queried `lawyers` only, so a published firm was invisible even when its practice areas matched. The page now fetches published chambers alongside lawyers and offers All / Lawyers / Law Firms tabs with counts. A firm card shows logo, name, focus, location and a View firm action. Keyword and location work across both result types, and practice-area matching uses the canonical `chamber_specialties` relation rather than the free-text focus line. Empty states now distinguish no lawyers, no firms, and no filter match.
- **A firm's posts, articles and podcasts live on its own page**: Content Studio recorded `chamber_id` for articles but podcasts had no firm column, so a firm post could miss its page and a podcast never could reach it. Podcasts now carry `chamber_id`; Publish as applies to both forms, validated server-side, defaulting a non-staff user who manages one firm and never silently filing platform staff. Firm pages render linked articles and podcasts, the firm dashboard lists Content Studio posts beside press releases, and the directory reader sanitizes stored HTML. Both migrations are live; the backfill matched no rows because the only firm is owned by the platform admin account, so its historical posts stay unattached rather than guessed. Indexes match the chamber/status/created reads.
- **The app publishes without WordPress**: Slack approval marked an article published only after WordPress accepted it, so the old site owned the write path. Approval now publishes locally first; WordPress is an opt-in mirror. `POST /api/ingest/articles` gives an external automation the same path, with scoped tokens stored as hashes, idempotent source keys, strict category and status validation, and scheduled rows published by the hourly function. The article status check gained `scheduled`.
- **Practice areas carry years of experience and a work overview**: Ranking by years in the area a client searched was impossible because a practice area stored only a specialty id. A lawyer now lists up to three areas, each with years and a short overview. Search filters to the matched area and sorts by those years first; unstated years rank below a stated figure. The profile shows the years and the overview beside each area.

### Changed

- **Silent Supabase failures now fail loudly**: A broken query returns `{ data: null, error }`, and code that destructures only `data` renders it as empty content. Three shipped bugs were that shape: the TV playlist vanished, 1,752 covers disappeared, the sitemap emitted broken URLs. Added `lib/supabase/report.ts` (`reportQuery`) and an ESLint `no-restricted-syntax` guard that flags `const { data } = await …` and `.then(({ data }) => …)` with a single destructured property — 409 existing sites are now visible as warnings to fix as they are touched. Converted `lib/api/articles.ts` (article, related, podcast reads) and `app/sitemap.ts` (all four paged queries, which previously broke out of their loop on any error without saying why).
- **Regulatory Updates leads the front page, and Sports Law retires**: The homepage now prefers a Regulatory Updates article as its lead and carries a Regulatory Updates strip beneath it; the general feed is the fallback. The category appears first in the Insights tabs, in the header and footer, and replaces the retired Sports Law section. `/category/sports-law` permanently redirects to `/insights`, and the empty Regulatory Updates page says so rather than returning 404 under a live navigation link.
- **The platform is positioned globally**: Site metadata, feed copy, the directory hero and call to action, help text, privacy wording, corporate-post descriptions, auth email footer and newsletter copy no longer describe Lawyard as a Nigerian or African platform. The directory tagline is "Your trusted legal directory"; the platform describes itself as "a premium legal media and services platform". Legal terms and the Nigerian legislation catalogue keep their jurisdictional wording because that is a fact about the entity and the product, not a restriction.
- **Service requests carry no booking fee**: A client had to pay a Lawyard booking fee before a brief reached a lawyer, which made the platform an intermediary between them and contradicted the discovery-only rule. The request is created directly in `requested` state; no Paystack transaction is opened, no fee is stored, and the form says fees are agreed with the lawyer. Legacy paid rows still resolve through the old verification path.
- **Lawyer plans rebuilt as Basic $50 and Premium $100**: The plans table held dollar-era rows rendered as naira with no tier identity. Basic ($50/year) and Premium ($100/year) replace them, with `price_usd` for display and `tier_key` for the tier the payment webhook writes. The naira charge is left at 0 because Tobi has not set it: the page shows the dollar figure and "Naira price pending", and checkout refuses rather than converting at a guessed rate. Direct contact is granted to Premium; a Basic profile is discoverable but its inquiry and service-request forms are withheld and the server refuses them.

### Fixed

- **Uploads are counted, and the purge walks the new keys**: A guest can ask for a signed upload URL with nothing but a firm id, so the directory now counts: twenty upload batches an hour per connection, sixty per firm, ten first messages an hour. The counter lives in Postgres behind one atomic function, so it holds across serverless instances and survives a deploy; if the counter is unavailable the upload proceeds, because the inspection at submit is the real gate. The daily purge now walks both storage prefixes — it still walked the retired inbox/ key and would have purged nothing — and clears old counters. Two corrections from walking the page on a phone: the firm logo no longer collides with the card edge, and the empty “no lawyers listed” line is shown only to someone who can edit the firm.
- **Refusals reach the sender instead of a digest**: A production build does not pass a thrown error message to the browser: Next.js swaps it for a digest, so every refusal the form is supposed to explain arrived as a bare failure. That covered the cases the product depends on — a phone number in the message, a PDF carrying scripts, a document with macros, a link that has expired, a thread the caller does not own. Those refusals are now returned as a result and shown in place: the sender reads the exact reason, keeps what they typed, and can remove the file and send again. The attachment table and its private bucket are live in production, and the whole round trip has been exercised end to end against it.
- **Attachments stay hidden until the schema exists**: Code and schema ship separately: production, a branch preview, or a fresh project can have the composers without the attachment table or bucket. The attach control is now rendered only after /api/inquiry-attachments/status confirms both exist, and the upload endpoint answers 503 with plain words instead of failing at the last step. One shared AttachmentField now backs all three composers — first message, firm reply, client reply — so the caps, wording and file list cannot drift.
- **The search sidebar was unreadable and half of it did nothing**: Filter inputs used white text on a near-white background, and the Experience Level control filtered on a column that does not exist. Rebuilt the sidebar on theme tokens with visible borders, focus states, grouped sections, a mobile Filters disclosure and an active-filter count. Removed the dead control and corrected Price Range to send `cheap`, `economy`, `moderate` and `ultra_high` instead of currency glyphs. Reset and apply now round-trip through the URL predictably.
- **`text-accent` was white on white**: `--accent` was shadcn's neutral `oklch(0.97 0 0)`, so every accent link — including the firm card title and its View firm action on hover — disappeared. The accent is now Lawyard gold: `#a16207` in light mode (4.9:1 on white, and white text on the fill also clears 4.9:1) and `#e0b84c` with near-black ink in dark mode (9.6:1). Filter selections use a gold border and tint with foreground text so state is visible without low-contrast gold copy, and the directory header CTA now uses the same accent instead of the old bronze fill.
- **The WordPress corpus is level again, and the sync can see past page one**: The WordPress-to-articles sync was removed on 21 November when the news site was split from the directory. Fifteen days later the corpus was 102 posts behind: Supabase stopped at 20 November while WordPress had published through 4 December. The sync is restored and now pages through WordPress instead of reading only page 1, which had silently capped every run at a hundred posts. A reconciliation run imported 99 missing articles with no failures. A slug comparison also surfaced two defects: roughly 410 articles carry a mangled Naira slug from an earlier import (percent-encoded characters stripped), and seven WordPress posts still have no matching row.
- **Contact links work on the directory host**: The pricing 'Contact sales' action, the help footer and the empty search state all pointed at `/contact`. On `directory.lawyard.org` the middleware rewrites that to `/directory/contact`, which did not exist, so the primary CTA landed on a 404. A directory contact page now reuses the existing form and inbox.
- **Directory footer and email footers positioned globally**: The copy sweep covered page metadata and body copy but missed the brand block in `config/site-config.json`, which the directory footer renders verbatim: it still opened with "Lawyard is Nigeria's premier legal media and services platform". The brand description, its unused SEO title and description, and the "for Africa" lines in the email and invoice footers now describe the platform without a home-market claim.
- **Firm plan charged once, not per lawyer**: The card read one annual fee of ₦1,000,000 for the firm, while checkout sent the 15-profile entitlement as a quantity and the server multiplied the plan price by it — ₦15,000,000. The amount is now the plan price; seats only set the entitlement, and a payment can no longer leave a firm with fewer seats than it lists. The two webhook paths also disagreed on the firm tier (one wrote `free` for a paid firm, the other `enterprise`); both now write `premium` for the firm plan.
- **The clients tab renders, and client plans are defined**: The pricing page built its cards from hand-written copy in the file, matching database rows onto them by name. The client role had rows but no copy, so the tab rendered nothing. Database rows are now the source and copy is merged where present. The client offers were also junk - naira columns holding the old dollar values, N1 and N3 - so they are replaced by Free (browse, two profiles) and Premium (unlimited profiles) with the amount flagged pending until Tobi sets it.

### Docs

- **Host merge planned as 24 machine-readable tasks**: The directory and the news site are separate origins today, which is why sessions cannot cross and account links point away. `docs/plans/merge-hosts.jsonl` plans the merge after the WordPress cutover: pick the URL shape, inventory and generate the 301 map, replace middleware's host branch with a path table, resolve the five colliding paths, collapse account links to same-origin, unify sitemap and robots, move every absolute URL (Supabase auth, Paystack, Slack, emails, stored ad hrefs), then verify auth, money and ads before the domain flip. 24 tasks, ~73 engineer-hours; every task carries a rollback and the plan is explicitly blocked on cutover stability.

## 2026-12-05

### Added

- **Firms can upload a logo**: The firm dashboard had no way to set a firm image. `chambers.image_url` existed and the public page rendered it, but the firm form had no field for it and the save action hardcoded `image_url: null`, so every firm fell back to the building placeholder. Added a logo field to the firm form, backed by the existing `listings` bucket upload (images only, 2MB, public URL — the same action the gallery and lawyer photos already use), validated server-side so only an uploaded http(s) URL is stored and removal writes null. The legacy add-listing firm form now uploads rather than asking for a raw URL. Firm avatars render logos contained rather than cover-cropped, because a firm logo is usually wide while a portrait is not.

### Changed

- **preview.lawyard.org serves the main site, not only the directory**: The proxy folded any preview.* host into the directory branch, so every path was rewritten to /directory and the branded review host could never show the news front end. It now falls through to the main-site branch exactly like lawyard-v2.vercel.app: news at /, shop at /shop, and /directory redirecting to the public directory host. The review host stays out of search through x-robots-tag. Separately, the hostname had never resolved: preview.lawyard.org was a project domain at Vercel with no DNS record at Bluehost, so no certificate could be issued. A CNAME to cname.vercel-dns.com was added; Vercel verified the domain and issued the certificate.

### Fixed

- **NEXT_PUBLIC_SITE_URL carried a newline in production**: The production environment variable was stored as `https://directory.lawyard.org\n`, so every URL built from it was malformed: the sitemap emitted `<loc>` values broken across lines, Slack review links, payment callbacks and inquiry emails carried the newline, and the new My Account link rendered `href="https://directory.lawyard.org\n/login"`. Browsers strip the character when parsing, which is why it survived unnoticed. Re-set the variable in Vercel without the newline, and made the two new consumers trim and strip trailing slashes defensively.
- **My Account pointed at /signin, a route that never existed**: The news header shipped `href="/signin"`, which 404s on every host. The account lives on the directory origin, and cookies are per-origin, so rewriting `/login` locally on the news host would have created a session the directory cannot see. `lib/account-links.ts` builds account URLs from `NEXT_PUBLIC_SITE_URL`, the dashboard menus use it (login, dashboard, orders, account, sign-out now does a full navigation), and the middleware normalises `/signin` to `/login` and redirects both from any non-directory host to the directory origin. If the cutover merges the news site and directory onto one host, only that variable changes.
- **Firm page hero cut the logo in half**: The firm page hero card carried `overflow-hidden` while pulling its avatar row up by 56/64px, so the card clipped what it was supposed to frame: the top half of the logo tile and the top of the firm name were cut off, reading as a flat edge across the tile. Removed the clip, moved the overlap onto the tile itself, gave the card its own top padding so the name sits inside it, widened the gap under the Back to Directory pill so the tile no longer collides with it, and centred the empty-state placeholder icon in the tile. Directory list rows now give the avatar a fixed tile as well, so a wide logo cannot stretch the row.
- **Homepage TV section: the playlist that was never there**: The Lawyard TV player sat in an 8-of-12 column with a dead 4-of-12 column beside it, which read as a left-aligned video on a wide page. Cause: the podcasts query selected `featured_image`, a column that does not exist, so PostgREST returned 400, the error was swallowed, and the playlist rendered empty. Fixed the query (real columns, `media_type` filtered in SQL, error logged), derived YouTube posters from `media_url` because podcasts has no image column, made the player link to its first video, and made the player span the full row when there is no playlist. The WordPress import stored every video twice (slug and `podcast-` slug), so the list is deduped by title preferring the row with a YouTube source.
- **Restore 71 article covers the WordPress import dropped**: 1,752 published articles had `featured_image` NULL, so every cover fell back to the grey placeholder — the news homepage looked image-less because its newest batch (2026-11) was entirely in that set. Root cause: the WordPress importer cached media URLs in batches and wrote NULL for a whole batch when its media prefetch came back short, which is why the holes are whole months (2020-04..2021-02, 2026-11). `scripts/backfill-featured-images.mjs` resolves slug → `featured_media` → `source_url` on WordPress and patches only the NULL rows; 71 recovered, 1,681 remain (1,435 point at WordPress attachments that no longer exist, and WordPress itself renders no cover for those posts; 246 have no featured image at all).

## 2026-11-25

### Added

- **Addresses and numbers are blocked inside messages**: Keeping the conversation in-app only matters if the obvious exit is closed: typing an email or a phone number into the first message. Messages through a firm or lawyer thread are now screened for email addresses (including bracketed obfuscation), phone numbers in any spacing, and social handles. A hit blocks the send with a message naming what was found. Money, dates, suit numbers and years do not match. Website links are still allowed because the firm's site is published on its page by decision. Every block is recorded in contact_flags for review, which is how you see whether a listing is systematically pushing clients off-platform.

### Changed

- **Lawyer inquiries are threads too**: The lawyer notification had already been reduced to a pointer, but the inbox only listed messages — there was nowhere to reply. Lawyer inquiries now carry a token thread like firm ones: the lawyer replies from the dashboard, the client answers through a private link, and neither sees the other's address. The client's email and phone are removed from the authenticated grant, so a lawyer cannot read them from the row. The public form no longer requires an account. Both provider inboxes now share one component.

### Fixed

- **Lawyer pages had no metadata, and no readable practice areas**: The lawyer page inherited the directory title and had no description, canonical or OG tags, so every profile looked identical to a search engine. It now generates a title from name, role and location, a description from the brief bio plus practice areas, a canonical on the directory host, and an OG profile. Thin profiles — no bio, no brief bio, no areas, unverified — are served noindex, follow, the same exist-vs-index split as firm pages. Verifying that surfaced a worse defect: lawyer_specialties returned nothing to anonymous readers, so no public page ever showed a practice area and the code masked it by inventing "General Practice". The policy and grant are re-asserted.

## 2026-11-24

### Added

- **A firm page can be contacted**: Firms became publishable on their details, which means a page can be live with no email, phone or website. Its only action was `request to join this firm` — for lawyers — so a client had nowhere to go. `chamber_inquiries` stores the message, open to guests because a signup wall in front of the page's one action defeats the purpose. Delivery prefers the firm's address, then the login emails of its admins, then the Lawyard inbox, so an unclaimed listing still reaches a human. Server-side validation and a honeypot are the spam gate; reads are limited to the firm's owner and admins.

### Changed

- **Client conversations stay on Lawyard**: The inquiry flow handed the firm the client address and told it to reply directly — a one-click bypass of the directory. Firms and lawyers no longer publish email or phone (website stays), notifications are pointers with no client details and no message body, and every inquiry is now a thread: the firm replies in its dashboard, the client replies through a private token link mailed to them. Client email and phone are revoked at the column level, so a firm admin cannot read them even though it can read the row. Existing inquiries were backfilled into one-message threads.

## 2026-11-22

### Changed

- **A firm page exists on its details; indexation is a separate bar**: The gate asked for a description, a contact channel and an image, and treated three matters as the substitute for prose. A firm that incorporated last month has none of that, so the rule excluded exactly the new supply a cold-start directory needs. Existing now requires firm details only: name, location, at least one practice area. Description, contact, images and matters are optional. Indexing is decided separately — a page with no description and fewer than three matters is served noindex, follow and kept out of the sitemap. Publishing is one-way, and the save action writes published_at for the first time; until now nothing in the product ever set it.

## 2026-11-21

### Added

- **House ad inventory moved from theme slots to the database**: The live WordPress page carried `ad_before_content`, `ad_after_content` and `ad_container_bottom` as hand-edited theme slots plus an AdSense widget — swapping a creative meant editing a post body. Added `ad_slots` (placement, creative, destination, flight window, weight, intrinsic image size) with an admin CRUD page at `/admin/ads`, and a server `<AdSlot>` that renders the live creative or nothing. Four placements wired into the corporate-post and insight article templates; destinations are restricted to http(s) or site-relative links and marked `rel="sponsored nofollow noopener noreferrer"`; the stored image size reserves the box so an ad load cannot shift the article.
- **Ad delivery counters — the sold inventory finally has a report**: Vercel Analytics covers pageviews, GA4 covers the WordPress host and AdSense reports only the units Google fills, so the house banners had no numbers at all. Added `ad_events` (daily rollup per creative per kind) written through a SECURITY DEFINER function, an `/ads/click/[id]` redirect that counts clicks server-side before sending the visitor on (destination re-validated — no open redirect), and a viewport beacon that counts an impression only when the creative is seen, once per session. `/admin/ads` now shows 7-day views and clicks with 28-day CTR.
- **Firm pages can carry practice areas and matters**: chambers.focus was a single TEXT tagline, so a firm's practice areas existed only as an aggregate of its member lawyers — empty for a firm with no members, which is every firm today. Practice areas are now a chamber_specialties relation, backfilled from each focus line by exact taxonomy match, and chamber_matters holds cases, arbitrations, advisory and transactional work with court, suit number, citation, year, side, role and outcome. Naming a client requires recorded consent, enforced by a constraint; matters default to anonymised. The public page renders matters, links each area into search, and no longer shows "0 Lawyers".
- **Chambers bill per seat; membership became a real relation**: Being in a firm was one mutable column (`lawyers.chamber_id`): no firm could add a lawyer, no lawyer could leave, and the price sheet's "Maximum of 15 lawyers" was copy. Added `chamber_members` (pending/active/ended history, one open membership per lawyer), `chamber_invites` (14-day token), `chambers.seat_limit`, and `chamber_accept_seat()` — a SECURITY DEFINER activation that row-locks the chamber so two accepts cannot take the same last seat. Firm plans now require the chamber they upgrade, charge price × seats and write `seat_limit`; renewal extends a running term. New Team & seats page, public "request to join", and leave/withdraw states.

### Fixed

- **Corporate Post page printed its own HTML as visible text**: `app/directory/corporate-posts/[slug]/page.tsx` rendered `{article.content}` as a React child, so React escaped the body and the post showed `<p><a target="_blank"…` instead of the announcement. It now injects the body and follows the same article layout as `/insights/[slug]`: serif headline, brand + tier line, date/read-time strip, share bar, 16:9 cover, 8/4 grid with a sticky sidebar (search, recent posts, submit CTA), paid-announcement disclosure and related posts. `lib/sanitize.ts` cleans submitted HTML on save (tag allowlist, safe schemes, forced `rel`, empty paragraphs dropped) and again on read; excerpt fallbacks are plain text. `/directory/knowledge/[slug]` had the same escaped body and was fixed with it.
- **Two migrations shared version 20261121000001, blocking every push**: The observability work committed `20261121000001_app_errors.sql` after `20261121000001_ad_slots.sql` had already been applied, so `supabase db push` aborted on a duplicate `schema_migrations` key — and any later migration with it. Renumbered the unapplied file to `20261121000003_app_errors.sql`; history for the applied version is untouched. `pnpm check:migrations` is clean at 47.
- **`check:migrations` called a duplicate version clean**: Two files claimed version `20261121000002`; `supabase migration list` prints one row per version, so the drift check reported "clean — 47" while 48 files sat in the folder and one of them could never be applied. `scripts/migration-drift.mjs` now scans the directory before touching the CLI and fails on duplicate versions and on names Supabase would silently skip (`<14-digit>_<name>.sql` only). Caught a live duplicate on its first run.
- **Account role was asked twice, then rewritten silently**: Signup asked Lawyer/Client, the category cards asked again, and each form submission overwrote `profiles.role`: a client who applied as a law firm became `lawyer` silently, and `'chamber'` was a role the CHECK constraint forbids, so two branches could never run. Signup radios removed — the `/add-listing` category sets the role once, in `signup` and for OAuth in `auth/callback`; form-level writes deleted; a firm seat promotes `client → lawyer` only. Editing a listing no longer nulls `chamber_id` or resets verification, a delegate admin save no longer takes `chambers.user_id`, and a firm's gallery/video caps read the firm's plan.
- **Draft firm pages render with noindex instead of 404**: The publish gate hid unpublished firms from every listing surface but the detail page returned 404 for them, so the only firm in the directory was unreachable by direct link. A draft now renders in full with a banner naming what is still missing, a complete/claim route, and robots noindex, follow. Discovery is still gated: search, the homepage and the sitemap all filter on published_at, so a draft is reachable but never indexed. The page also gained generateMetadata (title, description, canonical, OG) and the directory layout now sets metadataBase to the directory host, so canonicals no longer point at the news site.
- **Specialty taxonomy had drifted from the database**: data/specialties.json, which drives the header, the category picker and search slug mapping, offered five ids the specialties table does not contain (banking-and-finance, mediation-and-arbitration, privacy-and-data-protection, dispute-resolution-law, commercial-law) and omitted intellectual property, maritime and taxation. Both junction tables point at the table, so the ids the UI offered could not be saved, and a firm could not record the area named in its own tagline. The two advertised-but-missing areas now exist, the JSON matches the table, and the focus backfill was corrected — it stripped the taxonomy suffix case-sensitively, so it had matched nothing and left chamber_specialties empty.

## 2026-11-09

### Added

- **Per-account coupon caps**: Tobi's partner codes need "useable three times by an account", which the table could not express — `max_uses` is a global total and `frequency_days` is a global cooldown. Added `coupons.per_user_limit` (`20261109000001_coupon_per_user_limit.sql`), enforced in `validateCoupon()` against `transactions.metadata->>submitter_id`, with a fallback to the caller's session so client-side previews check the right account. Admin create/edit/table gained a "Per account" field

### Fixed

- **Every category page was dead**: `articles.category` became `TEXT[]` in `20260616000004`, but the query layer still filtered with `.eq('category', 'news')` — PostgREST answers `400 malformed array literal` and the error was swallowed, so `/insights?category=*` rendered empty and `/category/*` called `notFound()`. Added `categoryCandidates()` + `.overlaps()` in `lib/api/articles.ts` so a slug (`news`, `sports-law`) matches the label actually stored (`News`, `Sports Law`); applied at the insights page, category page, knowledge category page and related-articles query. Verified against production: news 1000+, opinions 235, judgements 30, sports-law 6, corporate-post 2
- **Corporate Posts listing starved by ordinary articles**: `app/directory/corporate-posts/page.tsx` pulled the 50 newest published articles and filtered in JS. Now filtered in Postgres via a new `articleType` option on `getPublishedArticles()`
- **"Corporate Posts" missing from the site's Categories nav**: the header dropdown (desktop + mobile) and the footer list were hardcoded to five/six legacy categories. Added Corporate Posts → `/category/corporate-post` in `components/Header.tsx` and `components/Footer.tsx`, plus a chips entry on `/insights`
- **Auth email links 404'd on the WordPress main domain**: supabase confirmation/magic-link/recovery links open `www.lawyard.org/auth/callback`, which is still WordPress (404 + a search form nobody reads). Added `app/auth/callback/route.ts` — forwards the whole query to `directory.lawyard.org/auth/callback` so the code exchange can run. The remaining half is a dashboard change: allow-list the directory URL in Supabase → Redirect URLs (D12)
- **Email verification links signed nobody in unless opened in the same browser**: A confirmation link issued by the Send Email hook pointed at GoTrue's `/auth/v1/verify`, which redirects with either `?code=` (PKCE — the exchange needs the code-verifier cookie) or `#access_token` (a fragment a server route can never read); the user was verified in `auth.users` but landed on `/login?message=Missing authentication code`. Added `lib/auth/confirm.ts` — `verifyOtp({ type, token_hash })` needs no cookie, so a link opened on a phone or in another browser completes; `?next=` intent is preserved and recovery routes to the security tab. `/auth/confirm` and `/auth/confirm` on the directory host serve the same handler, and the hook now mails `/auth/confirm?token_hash&type&next` instead of the GoTrue hop.

## 2026-11-05

### Docs

- **Living docs are now data**: `docs/data/{features,changeset,defects,questions}.json` are the source of truth; `docs/FEATURE-STATUS.md` and `docs/TOBI-12SEP-CHANGES.md` are generated by `scripts/docs.mjs` (`pnpm run docs:render`). `docs:check` fails on drift, duplicate/dangling ids, or an evidence path that no longer exists; `docs:ask` prints Tobi's open questions. Changeset items now record `alternatives` — the option not taken and why it lost

## 2026-11-04

### Docs

- **`docs/FEATURE-STATUS.md` re-verified against code**: 20 features checked post-deploy, 15 clean, 5 shipped-with-gaps; new **§6 defect table D1–D9** — ledger-per-page pricing (plans seeded in USD but rendered ₦), unenforced firm/chamber gallery caps, ₦0 silver placeholder, ₦100 corporate-post test price, card-level bookmark gap, dead Calendly fields, empty dashboard dirs, missing admin analytics, two error boundaries
- **`docs/TOBI-12SEP-CHANGES.md` post-build verification**: each gap mapped back to its C-item so the Tobi checklist and the code agree

## 2026-10-28

### Added

- **Product-owner board**: token-gated `/product-owner` — pending questions + insight dump for Tobi (`app/product-owner/`, `app/api/product-owner/route.ts`, `components/product-owner/ProductOwnerBoard.tsx`, `20261028000001_product_owner_questions.sql`); later replaced by an embedded view of the shared project board, with a middleware exemption so `/product-owner` skips the directory rewrite (`7454fc2`, `518a5e3`)

## 2026-10-20

### Added

- **`docs/AUDIT-2026-10-20.md`**: full-repo audit — 3 critical (self-service admin promotion via unrestricted `profiles.role` UPDATE; leaked keys in git history; unauthenticated `/api/auth/hook` mail relay with HTML injection), high/medium findings on cron + payments + RLS, plus a suggested fix order

## 2026-10-18

### Added

- **Lawyard Lens (C09)**: thin bespoke courses — `courses` + `course_enrollments` tables (AI Governance seeded at ₦200k / ₦150k for subscribers), `/lens` + `/lens/[slug]` pages, Paystack checkout with the subscriber discount computed server-side from `profiles.subscription_tier`; `course_enrollment` handled in both the webhook and `verifyPayment` (`app/directory/actions/courses.ts`)
- **Law-firm admin role + PR publishing (C17)**: `chamber_admins` (owner/admin, multi-user, RLS-managed; creator auto-registers on chamber create) — delegates manage the listing via `/dashboard/chamber`; `publishPressRelease()` inserts `article_type='press_release'` as `pending_review` and posts to Slack for editorial approval; the public firm page renders published PRs, the main Insights feed excludes them
- **Law-firm page parity (C11)**: `20261016000005_chambers_parity.sql` adds `working_hours`, `faqs`, `gallery_images`, `intro_video_url`, reusing the lawyer editors; display sections added to the public page
- **Service requests (C14/C15)**: `20261016000003_service_requests.sql` + `service-requests.ts` + `ServiceRequestForm` — structured service type/scope/budget request, **payable** via Paystack before the slot is confirmed (no free bookings)
- **Post quotas + paid extras (C05)**: `20261016000002_post_caps_and_credits.sql` + `lib/directory/publishing.ts` quota model (free 1 total → paid 3/month → extra posts as one-off credits) + `PublishQuotaBanner`
- **Premium intro video (C08)**: `20261016000004_intro_videos_bucket.sql` + `upload-intro-video.ts` + `IntroVideoField` (self-hosted upload **or** external URL), tier-gated
- **Private pricing (C12)**: `20261016000001_add_hide_price_to_lawyers.sql` + `LawyerForm` toggle → profile shows "Contact for pricing"
- **`lib/currency.ts`**: NGN formatter as the single source of truth — hardcoded `$` stripped from the pricing fallback, `getPlans()` and the `Price` component (C20)

### Changed

- **"Chamber" → "Law Firm" (C23)**: all user-facing labels switched through centralized `TERMS` (`lib/constants.ts`) — nav, dashboard, forms, pricing, help; the `chambers` table and `/directory/chamber/*` routes unchanged
- **Three-tier pricing (C02)**: Free → Silver → Premium ladder in `lib/directory/publishing.ts`, wired into plans/pricing
- **Featured placement (C03)**: `.order('is_featured', desc)` on `getLawyers`/`getChambers` + a visible Featured badge on cards
- **Gallery caps (C10)**: enforced by tier (free 3 / premium 6, higher for law firms) with image type/size validation
- **Calendly removed from UI (C16)**: field dropped from `LawyerForm` and the profile display; `calendly_url` column retained
- **Bookmarks → "Saved Lawyers" (C18)**: renamed in sidebar, mobile nav and page title; subscription/history duplication cleaned up
- **Directory insights (C07)**: `/directory/insights` now surfaces published articles instead of a ComingSoon stub; `getPublishedArticles()` `excludeType` accepts an array
- **NGN transactions (C20)**: pricing/plans/currency flows record and display ₦ end-to-end

### Fixed

- **OAuth-only accounts at login**: users who signed up with Google and had no password got a dead-end "Incorrect email or password" / "log in instead" on login/signup. Added `lib/auth/oauth-account.ts` (service-role lookup, fires only after a failed credential attempt — same enumeration surface as Clerk/Auth0 identifier-first flows) so they now see "This account signs in with Google. Continue with Google, or use 'Forgot your password?' to set a password." (`app/directory/login/actions.ts`)
- **Auth email hook built 404 verify links**: `buildConfirmationUrl()` used `emailData.site_url` (the app domain) as the base — GoTrue hosts `/auth/v1/verify` on the Supabase project domain, so every confirm/magic-link/reset link 404'd. Now always built on `NEXT_PUBLIC_SUPABASE_URL` (`app/api/auth/hook/route.ts`)
- **Lint was dead repo-wide**: `pnpm run lint` ran `next lint`, which fails with "Invalid project directory provided" on Next 16 (and no eslint config existed). Added `eslint.config.mjs` (eslint-config-next 16.2.0 flat config), switched the script to `eslint .`, and fixed all **58 errors** it surfaced (46 unused vars/imports, 11 from a `ToolBtn` nested inside render in the rich-text editor, 1 TDZ/immutability in `theme-provider`). Now 0 errors / 181 warnings
- **Silently unapplied migrations**: added `scripts/migration-drift.mjs` + `pnpm run check:migrations` — parses `supabase migration list` and exits non-zero when local files are unapplied (or migrations exist only remotely). Also `pnpm run migrations:push`. Wired into `HANDOFF.md` §7 and the lawyard-ops skill's Verification Gates

## 2026-10-16

### Docs

- **`docs/TOBI-12SEP-CHANGES.md` added**: item-by-item walkthrough checklist (C01–C22) of Tobi's 12 Sep requests — index table + per-item decision/checkbox, anchored to the transcript + `docs/FEATURE-STATUS.md`
- **`docs/FEATURE-STATUS.md` added**: canonical feature status board (✅ shipped · 🟡 partial · 🟦 scaffolded · 🔴 not started · 💬 spec'd-only), verified against code 2026-10-16 — supersedes the README §Status table + `docs/features.md`
- **`HANDOFF.md` added**: cold-start handoff (locations, people, the uncommitted changeset, the 18 Oct call, the email-signing bug, open work, blocking prices, 12 Sep decisions)
- **12 Sep transcript decoded**: into `HANDOFF.md` §6 — monetization spine (enterprise > individual), chambers tier + admin role, silver/premium, post caps + paid extras, 1-min video, service requests (bookings must be paid; **no Calendly**), private pricing, directory-attribution removal, Lawyard Lens cross-sell, AWS move

## 2026-08-12

### Added

- **`lib/auth/auth-errors.ts`**: Single `mapAuthError()` source of truth — replaces 3 duplicated copies (directory login, auth callback, admin login)
- **`docs/CONTENT_WORKFLOW.md`**: Canonical doc for the three content pipelines (Articles / Corporate Posts / Podcasts): Supabase → Slack review → WordPress
- **`components/directory/LawyerCard.tsx`**, `components/ui/avatar.tsx`, `components/ui/section.tsx` — shared presentational components
- **Podcast approval in Slack**: `approve_podcast`/`deny_podcast` actions + `publishPodcastToWordPress()` (`lib/wordpress.ts`)

### Changed

- **Slack editorial pipeline**: Podcasts now post with full review buttons (View/Approve/Deny/Editor) instead of plain text; shared `reviewActions()` builder for all three content types; corporate post Slack messages include submitter name (`lib/slack.ts`)
- **WordPress integration**: Posts now upload featured images to WP media, auto-create tags, set categories/authors — podcasts embed audio/video, corporate posts use author 4 (Lawyard Staff), category 7358, per-brand tags + meta (`lib/wordpress.ts`)
- **Approval UX**: After approval Slack shows "👁 View on WordPress" + "↩ Rescind" — rescind reverts WP post to draft and moves article back to `pending_review` for all content types (`app/api/slack/interactions/route.ts`)
- **Corporate posts moved**: Routes relocated from `app/(main)/corporate-posts` to `app/directory/corporate-posts` with new submit/payment/success/[slug] pages; logged-in submitters now tracked (`author_id`, `submitter_name`); transactions record `currency: 'NGN'` explicitly
- **Article publishing gated on coupon**: `publishArticle()` now requires a valid free coupon (`validateCoupon`) — no coupon, no publish (`app/directory/actions/content.ts`, `components/ui/coupon-input.tsx`)
- **Article form**: Auto-saves draft to localStorage (`lawyard_article_draft`), full scheduling UI (DatePicker + time + timezone Africa/Lagos), coupon field required (`components/directory/forms/PublishArticleForm.tsx`)
- **Search**: New keyword box in sidebar filters (`q` param); `LawyerCard` extracted and reused on directory home + search (dedupe of duplicate card markup)
- **Pricing page dark mode**: Yellow-toned dark variants for prices, features, badges (`app/directory/pricing/page.tsx`)
- **BREVO auth emails**: New custom auth hook serves branded confirm/magic-link/reset/email-change emails via Brevo transactional (`app/api/auth/hook/route.ts`)
- **Corporate post Basic tier**: Still on TEST PRICE ₦100 — do not forget to revert after testing (`lib/corporate-posts.json`)
- **ARCHITECTURE.md**: Updated to reflect new auth + content pipeline layout

### Fixed

- **Login error masking by Supabase CAPTCHA**: All auth flows (directory login, magic link, signup, password reset, admin login) failed with `captcha_failed` but fell through to a generic "Something went wrong". Root cause: Supabase Auth CAPTCHA enabled while admin login sent no `captchaToken`; error mapping had no `captcha` case. Added `captcha` handling everywhere + consolidated error mapping into single source of truth (`lib/auth/auth-errors.ts`)
- **Admin login CAPTCHA support**: Previously sent zero Turnstile — hardcoded "Invalid email or password" masked real errors. Now includes Turnstile widget + `captchaToken` passthrough on both password + magic link actions (`app/admin/login/actions.ts`, `app/admin/login/login-form.tsx`)
- **Corporate post image upload RLS**: Guests could not upload images — route used `createClient()` (user-scoped) instead of service role, so Storage uploads failed under RLS (`app/api/upload/corporate-posts/route.ts`)
- **`sync_profile_to_lawyer()` trigger**: Ran unqualified `UPDATE lawyers` on raw user context where `public` not in search_path + fired for every profile insert including clients. Now role-gated to `lawyer`/`admin` and qualified `public.lawyers` (`supabase/migrations/20260630000001_sync_profiles_to_lawyers.sql`)
- **`handle_new_user()` schema init**: Added proper `LANGUAGE plpgsql SECURITY DEFINER` + COALESCE fallback chain (full_name → Google `name` → email local-part) + `first_name`/`last_name` split, fixing `full_name_length` violations on Google signups (`schema.sql`)

## 2026-07-28

### Added

- **Paystack webhook configured**: `https://directory.lawyard.org/api/webhooks/paystack` set on Paystack dashboard (live mode)
- **Drive client folder**: `Clients/Lawyard/` in Google Drive with `.env.local` + `lawyard-notes.md` (matches Avid and Grace format)

### Changed

- **Paystack currency explicit NGN**: `initializeTransaction()` now requires `currency` param (was implicitly NGN via account default). All callers pass `'NGN'` (`lib/api/paystack.ts`, `app/directory/actions/payments.ts`, `app/actions/shop.ts`, `app/actions/corporate-posts.ts`)
- **Transaction inserts record currency NGN**: All three flows (subscription, shop, corporate post) now insert `currency: 'NGN'` explicitly instead of relying on table default `'USD'`
- **Live Paystack keys**: `.env.local` + Vercel production switched from `sk_test_*`/`pk_test_*` to live keys. Test keys kept commented in `.env.local` for local dev
- **`NEXT_PUBLIC_SITE_URL`**: Set to `https://directory.lawyard.org` (was localhost)
- **Corporate post Basic tier price**: Temporarily set to ₦100 for live testing (was ₦175,000) — REVERT AFTER TESTING (`lib/corporate-posts.json`)
- **README**: Added "Questions for Tobi" section — 5 subscription prices in NGN unset + clash detection feature question
- **Pricing page dark mode**: All cards, tabs, notice section, and buttons now use yellow-toned dark mode variants for visibility (`app/directory/pricing/page.tsx`, `components/directory/paystack-button.tsx`)

### Fixed

- **Paystack public key trailing newline**: `echo` added `\n` to `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` on Vercel, causing "Please enter a valid Key" from PaystackPop. Re-set with `printf` (no trailing newline).
- **New user signup blocked by `sync_profile_to_lawyer()` trigger**: Trigger ran unqualified `UPDATE lawyers` for ALL profile inserts (including clients) in the auth trigger context where `public` is not in the search_path. Role-gated to `lawyer`/`admin` only and qualified `public.lawyers` (`supabase/migrations/20260630000001_sync_profiles_to_lawyers.sql`)
- **`handle_new_user()` missing full_name fallback**: Deployed version used direct `->>'full_name'` without fallback to Google's `name` field or email local-part. Caused `full_name_length` constraint violation when metadata lacked `full_name`. Added COALESCE fallback chain + `first_name`/`last_name` split from full_name.
- **Email signup redirectTo double prefix**: OAuth callback URL had `/directory/auth/callback` instead of `/auth/callback` — middleware already handles rewrite, causing double `/directory/directory/` prefix on production (`app/directory/login/actions.ts:117`)
- **Auth callback route double `/directory` prefix**: Same issue — `redirectTo` was building URLs with double `/directory` prefix (`app/directory/auth/callback/route.ts`)

---

## Maintenance

- **Never edit this file.** Add a row to `docs/data/changelog.json` (`id` = next `CH-###`, `date`, `type`, `title`, `detail`, optional `evidence`/`commits`/`changeset`/`defects`), then run `pnpm run docs:render`.
- The whole history is available as data: filter by `type`, group by `date`, or load it into a graph with `pnpm run docs:graph`.
- Dates are ISO (`YYYY-MM-DD`). A row whose date has no matching timeline session is flagged by the renderer.
