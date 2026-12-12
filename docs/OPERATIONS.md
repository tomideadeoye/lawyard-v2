# Running Lawyard in production

The things that keep the platform alive: the directory application on
`directory.lawyard.org` and the WordPress news site on `www.lawyard.org`. They
are converging: the article templates in this application now carry the news
site's advertising inventory, and the marketplace operations (database, payments,
editorial pipeline) already live here.

---

## 1. Advertising

**Decision (21 Nov 2026): direct-sold house inventory, held in the database.**
Google AdSense stays authorised on both hosts — `public/ads.txt` carries
publisher `pub-4277067372936546` — but **no AdSense unit is wired into a page**.
The previous site's three banner slots were hand-edited WordPress theme regions
(`ad_before_content`, `ad_after_content`, `ad_container_bottom`); inventory is
now data in `ad_slots`, edited at `/admin/ads`.

**How it works**

- One row per creative: placement, image, destination, alt text, intrinsic
  width/height, weight, active flag, start/end flight.
- `<AdSlot placement="…" />` (`components/ads/ad-slot.tsx`) resolves the live
  creative on the server and renders image → link → its label (default
  "Advertisement"). An empty, paused or expired slot renders **nothing** — no
  placeholder, no gap.
- Four placements: `article-before`, `article-after`, `footer-banner`,
  `sidebar`, wired into the Corporate Post and Insight article templates.
- Several live creatives in one placement: highest weight wins, ties go to the
  newest booking.
- Destinations are restricted to absolute `http(s)` or site-relative paths;
  external links carry `rel="sponsored nofollow noopener noreferrer"` and are
  reached through `/ads/click/[id]`, which counts the click server-side before
  redirecting. An unvalidated destination falls back to the home page rather
  than acting as an open redirect.

**Delivery reporting**

- An impression is counted when the creative is actually in view
  (`IntersectionObserver`, once per creative per session), not when the page
  renders — so a banner nobody scrolls to does not pad the report.
- Clicks are counted in the redirect route, so they survive ad blockers and
  browsers with JavaScript off.
- Both land in `ad_events` as a daily rollup per creative per kind, written
  through one `SECURITY DEFINER` function (`record_ad_event`); the table itself
  has no policies and is readable only by the service role.
- `/admin/ads` shows 7-day views and clicks with a 28-day CTR per creative.
- **Read the numbers as directional, not audited.** The counters are
  first-party and anonymous, with no bot filtering — fine for a house
  inventory conversation, not for billing a third party by impression. If a
  buyer demands audited numbers, that is what a third-party ad server is for.

**Assumptions behind those numbers**

- An impression is counted **once per creative per browser session**, when at
  least a third of it is in view. A reader who reloads counts again; a reader
  who returns next week counts again. Reach, not frequency.
- Clicks are counted at our redirect, so a click that is blocked before it
  leaves the page is still counted — the advertiser was owed the click either
  way. A click with no matching impression (a beacon that never fired) is kept,
  not reconciled.
- Both sides are ours: no third-party pixel, no cookie, nothing to add to the
  consent banner. That also means **no independent verification** — the report
  is what we say it is.
- The row that matters commercially is the placement, not the individual
  creative: two creatives rotating in `article-after` share the position's
  value even though their counters are separate.

**Models considered**

| Model | What it needs | Verdict |
|---|---|---|
| AdSense | Script in the layout, fixed slots, consent banner | Kept as an authorisation, not as in-article inventory |
| **Direct-sold** | Inventory rows, flight dates, creative + target URL | **Chosen** — the banners already on the site are sold, not filled |
| Both | AdSense as fill behind direct-sold | Revisit for the sidebar only, once there is traffic data |

**Why not AdSense in the article**: direct-sold placement is the higher-value
product and it is what proves the page can carry paid inventory. A Google unit
above and below a *paid* Corporate Post devalues the page a client forwards to
their own board. If Google revenue returns, put it in the sidebar — the one
position with no direct booking — not in the reading column.

**Non-negotiables, and how each is met**

- **Reserve space for every slot.** The row stores the creative's width and
  height, and the component renders them as `width`/`height`, so the box is
  reserved before the image arrives. Nothing shifts when an ad loads.
- **Label sponsored content.** Every slot renders its own label, and Corporate
  Posts carry brand name and tier above the fold — a regulatory expectation in
  a legal market, and an AdSense policy one.
- **Consent before personalised ads.** House ads are first-party images with no
  cookies and no third-party script, so they need no consent. **Any AdSense
  unit reopens this** and must not ship before the consent banner covers it
  (NDPA, plus AdSense's EU/UK rules).
- **Keep `ads.txt` authoritative.** `public/ads.txt` mirrors the WordPress
  line. Append a second network's line; never replace AdSense's while it is
  still serving.

**Open**

- **No bot filtering on the ad counters.** Impressions are counted by the
  beacon and clicks by the redirect; neither tries to separate a person from a
  crawler or a scripted request. Add filtering only when a number is used for
  billing.
- **The seeded creatives hotlink `www.lawyard.org/wp-content/…`.** They work
  only while WordPress runs; copy them into Supabase Storage and repoint the
  rows before cutover.
- **Direct-sold and the paid tiers are still two steps.** The Core and Pro
  Corporate Post tiers promise homepage placement; today that placement is
  booked separately in `/admin/ads`.

---

## 2. The database

Supabase (Postgres) holds articles, profiles, listings, transactions, coupons and
auth. It is the single point of failure for everything.

**Capacity and plan**

- The project is on a small/free-tier plan. Free tier pauses on inactivity, caps
  database size and storage, and gives limited backup retention — confirm the
  plan before launch traffic arrives.
- 11k articles with `content` HTML is modest (hundreds of MB at most), but the
  **media is the real weight**: ~9.5k images currently live on the WordPress
  host, not in Supabase. Moving them into Storage changes the cost profile — size
  the plan for egress, not just storage.

**Backups**

- Enable **point-in-time recovery** (paid tier) before cutover. Daily logical
  backups alone lose up to 24 hours of publishing and every transaction in
  between.
- Rehearse a restore into a scratch project once. An untested backup is a
  rumour.

**Migrations**

- Schema lives in `supabase/migrations/`. `pnpm run check:migrations` fails when
  the folder and the applied schema drift, when two files claim the same
  version, and when a file's name is not `<14-digit version>_<name>.sql`; run it
  in CI and before any push. The version prefix is the key in
  `supabase_migrations.schema_migrations` — unique per file, never reused, never
  changed once applied.
- Never patch production through the dashboard SQL editor without a matching
  migration file — that is how drift starts.

**Access and safety**

- Row Level Security is on for user-facing tables. Any new table ships with
  policies in the same migration, or it is readable by anyone with the anon key.
- The service-role key lives only in server code and Vercel env. It must never
  appear in a client component or a `NEXT_PUBLIC_*` variable.
- Give the team named accounts, not a shared login, and require 2FA on the
  Supabase organisation.

**CLI access**

- Migrations reach the project through the Supabase CLI, and every command must
  run against project **`jayjejqjswxtksvwoqxp`** in the Lawyard organisation. A
  token issued from any other organisation cannot see that project: the command
  fails with *"your account does not have the necessary privileges"*, which names
  permissions but actually means the wrong account. Check with
  `supabase projects list` before assuming the schema is at fault.
- Use a **scoped access token limited to this project**, not a personal,
  account-wide token. Export it as `SUPABASE_ACCESS_TOKEN` in the shell or in a
  local, untracked env file so it takes precedence over whatever account the
  machine happens to be signed into. Rotate it before it expires; a scoped token
  that lapses looks exactly like a permissions bug.
- Whoever holds the Lawyard Supabase account issues the token. An engineer's
  personal account must not be the path to production — it breaks the day that
  engineer leaves.

**Data lifecycle**

- Deletion requests (NDPA): identity is spread across `auth.users`, `profiles`,
  `lawyers`, `articles`, `transactions`. Deleting the auth user does not remove
  the rest — write down the order, or add a cascade.
- Retain financial records (transactions) for the accounting period required by
  Nigerian law; do not cascade-delete those with a profile.

**Staging**

- Use a second Supabase project for staging, and a Vercel preview environment
  pointed at it. Testing against production data is how a "quick fix" deletes a
  real article.

---

## 3. What else breaks that nobody lists

**Measurement**

- **Web Analytics + Speed Insights are installed** (`@vercel/analytics`,
  `@vercel/speed-insights`, mounted in the root layout). Traffic and Core Web
  Vitals appear under the project's Analytics tab in Vercel.
- **Error tracking is in-house**: `app_errors` table, `/api/errors` sink,
  `ErrorReporter` for uncaught exceptions and rejections, and the error
  boundaries report through the same channel. Review at `/admin/errors`.
  Provision it with `supabase/migrations/20261121000001_app_errors.sql`.
- Still to add: Search Console and Bing/IndexNow (so search visibility is
  measured, not assumed), and uptime monitoring on `/`, `/search` and the
  Paystack webhook.

**Search and discovery**

- Postgres full-text search covers the news archive today; verify it across 11k
  rows before launch, and decide whether category + date archives need pagination
  (they currently cap at the newest 30).
- Google News and Discover want a news sitemap, author pages with real bylines,
  and visible publish dates. The `articles.author_id` currently points at a single
  "Lawyard Staff" profile — that is a Discover ceiling, not a bug.

**Email**

- Brevo sends both the newsletter and auth mail. Verify the sending domain for
  `lawyard.org` and keep SPF/DKIM/DMARC records when DNS moves; auth emails
  landing in spam looks like "login is broken".
- Keep the newsletter consent list separate from transactional recipients — a
  marketing send to auth users is a compliance problem.

**Performance and cost**

- Images are hotlinked from the WordPress host with no optimisation. Once moved,
  serve them through a CDN with size negotiation, or the 9.5k covers will dominate
  bandwidth.
- Cache what can be cached: the front page and article pages are dynamic today.
  ISR with a short revalidate cuts database load without showing stale news.

**Security**

- Rate-limit the auth endpoints and the coupon validator; both are cheap to
  abuse.
- Keep Turnstile enabled on signup and login.
- The admin routes are role-gated in middleware; confirm no new route ships
  outside that check.

**Legal**

- Privacy policy, terms, cookie notice and a data-request contact must match what
  the site actually does (analytics, ads, newsletter).
- Corporate posts are paid content: the page needs a disclosure, and the invoice
  trail must survive in `transactions`.

**People**

- Roles: who can publish, who can approve, who can issue coupons, who can refund.
  The admin currently trusts the `admin` role broadly — split it before more staff
  get access.
- Write the incident runbook: who to call if Paystack stops, if Supabase pauses,
  if the domain fails to resolve.

**Vendors to keep an inventory of**

Vercel (hosting), Supabase (database/auth/storage), Paystack (payments), Brevo
(email), Slack (editorial approvals), Google AdSense, the registrar, and the
WordPress host during the transition. Each needs an owner, a billing contact, and
an export path.

## Deleting an account

A profile is the anchor for the person's listing and verification history, and
both foreign keys are `ON DELETE RESTRICT`: a delete that would destroy them
fails instead of proceeding silently.

Use this order, and do it deliberately rather than as cleanup:

1. Decide whether this is a **departure** (listing comes down, history stays) or
   an **erasure request** (personal data must go).
2. Departure: set the listing's `verification_status` to `pending` (it leaves
   search, because public reads require `verified`), and unpublish the firm if
   they own one.
3. Erasure: null the personal fields on `lawyer_verifications` (`full_name`,
   `scn`, `phone`, `firm_name`) and on `lawyers` (`name`, `email`, `phone`,
   `address`), keeping the row so the audit trail of "a check happened" survives
   without the identity.
4. Only then delete the verification row, the listing, and finally the profile.
   Deleting the auth user cascades to the profile, so it must be last.
5. Record the request and what was erased. This is the one operation that cannot
   be undone by a restore without also restoring the data that was asked to go.

## Backups

The project runs on Supabase's free plan, which has no daily backups and no
point-in-time recovery (`pitr_enabled: false`). Until that changes:

- `node scripts/snapshot-data.mjs` writes a gzipped JSONL copy of every table
  plus non-secret auth user fields to the private `backups` bucket.
- A scheduled job runs it daily at 03:15 Africa/Lagos and keeps seven days.
- `node scripts/snapshot-data.mjs --list` shows what is stored.

A snapshot is data only: it does not capture functions, policies or triggers, and
it cannot restore to an arbitrary second. Enable the paid plan's PITR before the
directory holds data the business cannot afford to lose.

## Editorial pipeline access (Shefiu)

The AI workflow, the scrapers and the Slack approval live outside this
application. Access is granted per integration, never by sharing the
service-role key or a personal account password.

| What | Who holds it | What they need | Blast radius if leaked |
|---|---|---|---|
| Brevo | Shefiu | A dedicated API key scoped to contacts and transactional mail, the newsletter and transactional list IDs, and ownership of the sending domain's SPF/DKIM | Sends mail as Lawyard; cannot read the database |
| Slack app | Shefiu | App ID, signing secret, bot token, channel IDs; the interactions URL must point at this app so approval buttons reach it | Posts to the workspace; cannot publish without the ingest token |
| Publish ingest | Us | A scoped token per integration, hashed at rest and revocable; one token for Shefiu's automation, one for our Slack handler | Creates articles only — no read access to any other table |
| Scrapers | Shefiu | Where they run, their schedule, output schema, image handling | Content quality, not system access |
| WordPress (legacy) | Us | Application password — retired at cutover | Full editorial control of the old site |

Rules:

- Rotate any key that appears in a transcript, screenshot or chat.
- The ingest token is scoped to article creation; it cannot read profiles or
  payments.
- If Shefiu's automation cannot be repointed cheaply, add a WordPress-compatible
  shim in front of the same handler. Do not keep WordPress in the write path for
  convenience — that is what makes cutover break approval.

## Newsroom accounts

A staff writer needs three things: an account, the `writer` role, and a way in
that is not the WordPress login. WordPress left with the domain, so the path is
Content Studio.

- **Roles live in auth `app_metadata`, not in `profiles.role`.** The profile row
  is editable by the account that owns it, so a role stored there can be granted
  by the person holding it — verified once, and recorded as D36. `app_metadata`
  is written only by the service role.
- **Never give a writer `admin` to unblock them.** Admin carries coupons,
  payouts and lawyer verification. `writer` writes and submits; it publishes
  nothing by itself.
- **Create and repair accounts with the script**, never by hand in the dashboard:

```bash
node scripts/invite-writer.mjs --list
node scripts/invite-writer.mjs writer@lawyard.org --name "Ada Obi"
node scripts/invite-writer.mjs writer@lawyard.org --resend      # new sign-in link
node scripts/invite-writer.mjs writer@lawyard.org --revoke      # back to a directory account
```

- The invite sends one email and lands the writer on Content Studio
  (`/dashboard/publish`). Staff are uncapped: the post allowance prices member
  content, not the newsroom.
- **Writer flow:** draft in Content Studio → status `pending_review` → Slack
  Approve → `published` in Supabase → the news front end revalidates. WordPress
  is a mirror behind `MIRROR_TO_WORDPRESS`, never the destination.
- **Admin access is decided by `app_metadata.role` alone.** `profiles.role` is
  not a second gate: it decides which dashboard a person sees (a listing, a
  firm), so requiring it to say `admin` would take the director's listing away
  to give him the admin screen. A disagreement is logged, not refused.
- **One person, one account.** Promote the account they already use rather than
  inviting a second address for the same human — a director with two logins is
  how access drifts. `--role admin` on an existing email is the whole operation.

## Who had WordPress access

Read from the WordPress install itself, 11 Dec 2026, not from memory.

- **19 accounts could write**: 5 administrators, 11 editors, 1 author, 2 contributors — out of **1,491 accounts total**, the rest being WooCommerce customer signups (spam: `seoseo…`, `oglyadoviy.space`, `anonmails.de`). The 1,472 customer accounts carry no editorial rights and are **not** migrated; they are the reason a "migrate all users" instruction would be a disaster.
- The newest editorial account is `lawyard_staff2` (registered Apr 2026), which is the shape of the writer who could not log in after the domain moved.
- `renixconsulting` (an outside agency) holds **administrator** on WordPress. If that engagement has ended, the account should be removed before the install is retired.
- **The install is still alive** on `box5547.bluehost.com` (`162.241.218.79`). It is unreachable through the domain because `www` now serves this application, but it answers normally when the hostname is pinned to that address:

```bash
curl --resolve www.lawyard.org:443:162.241.218.79 https://www.lawyard.org/wp-login.php
```

- The application still holds an administrator application password (`WP_USERNAME` / `WP_APP_PASSWORD`), so the user list is one call away:

```bash
curl -sS --resolve www.lawyard.org:443:162.241.218.79 \
  -u "$WP_USERNAME:$WP_APP_PASSWORD" \
  "https://www.lawyard.org/wp-json/wp/v2/users?roles=administrator,editor,author,contributor&per_page=100&context=edit"
```

- **Migrating a writer is an invite, not a password copy.** WordPress stores phpass hashes; this application stores nothing compatible. Invite each person, let them set their own credential, and retire the WordPress account with the install.

## Article ingest

`POST /api/ingest/articles` is the application's own publishing endpoint. It
exists so an external editorial automation can publish here directly instead of
writing to WordPress and letting the sync read it back.

**Authentication.** `Authorization: Bearer <token>`. Tokens are scoped to
`articles:write`, stored only as a SHA-256 hash, and revocable:

```bash
node scripts/ingest-token.mjs create "Editorial automation"   # prints once
node scripts/ingest-token.mjs list
node scripts/ingest-token.mjs revoke <id>
```

Never use the service-role key or the WordPress application password here.

**Body** — one article, `application/json`, at most 1 MB:

| Field | Required | Notes |
|---|---|---|
| `title` | yes | Up to 300 characters |
| `content` | yes | HTML, up to 200,000 characters |
| `category` | yes | Slug or label: `news`, `opinions`, `spotlights`, `judgements`, `corporate-posts`, `regulatory-updates`. Unknown values are rejected; `sports-law` is retired |
| `status` | no | `draft` (default), `review`, `publish`, `scheduled` |
| `slug` | no | Derived from the title when absent |
| `excerpt` | no | Up to 1,000 characters |
| `featured_image` | no | An http(s) URL |
| `scheduled_at` | required for `scheduled` | ISO 8601, in the future |
| `source_id` or `source_url` | recommended | Idempotency key; otherwise the slug is used |
| `author_id` | no | A profile UUID; defaults to the Lawyard Team profile |

Unknown fields are rejected rather than ignored, so a typo cannot silently drop
a cover image.

**Idempotency.** Re-sending the same `source_id` updates that article instead of
creating a second one. A slug already used by a different source returns `409`
with the existing id.

**Scheduling.** A `scheduled` article is stored with `status = 'scheduled'` and
`articles_scheduled_due_idx` keeps the scan cheap. The hourly Supabase function
`publish-scheduled` flips due rows to `published`; it must be deployed for
scheduling to work. Until then, send `status: 'publish'`.

**Response.** `201` on create, `200` on update, `422` with per-field errors,
`401` for a bad or revoked token, `429` above 120 requests a minute.

```bash
curl -X POST https://preview.lawyard.org/api/ingest/articles \
  -H "Authorization: Bearer $LAWYARD_INGEST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "CBN issues new circular on bank capital",
    "content": "<p>The Central Bank has issued...</p>",
    "category": "regulatory-updates",
    "status": "publish",
    "source_id": "wp-102938",
    "featured_image": "https://media.lawyard.org/covers/cbn.jpg"
  }'
```

**WordPress mirror.** Publishing is local by default. Set
`PUBLISH_TO_WORDPRESS=true` only while the old site is still public: Slack
approval then mirrors the post after the app row is published, and a mirror
failure no longer blocks publication. Remove the flag at cutover.

**Host.** The endpoint is reached through the same middleware as every other
route. `NEWS_SITE_URL` controls the article URL returned in the response; it
should point at whichever host currently serves the news site.

## Lawyer plans and contact

- **Basic — $50/year, Premium — $100/year.** `plans.price_usd` is the display price; `plans.price` is the naira charge and is **0 until Tobi sets it**. The pricing page shows the dollar figure and "Naira price pending", and `createPayment` refuses rather than converting at a guessed rate. Do not fill it with an assumed exchange rate.
- **Paystack cannot take dollars on this account** — tested 2026-12-06: `currency: USD` returns *"Currency not supported by merchant"*, and `/balance` holds NGN only. USD settlement is a Paystack pilot needing a dollar domiciliary account and approval. Every price is therefore charged in naira, including the dollar figures on the lawyer tiers; do not quote a dollar price a firm abroad can actually pay until the account is enabled or a second processor is added.
- **`plans.tier_key`** is what `/api/webhooks/paystack` writes to `profiles.subscription_tier` (`basic`, `premium`). Legacy paid tiers still map.
- **Contact is Premium-only.** `lib/directory/publishing.ts` → `canBeContacted`. A Basic profile stays discoverable, but the profile withholds the inquiry and service-request forms and both server actions refuse a submission. Do not rely on hiding the form alone.
- **Firm plan — ₦1,000,000 a year, per firm.** The fee covers up to 15 lawyer profiles and is never multiplied by the number of lawyers (PD-005). `seat_limit` is the entitlement, not the price; a payment must never leave a firm with fewer seats than it already uses.
- **No booking fee.** Service requests are created as `requested` with no transaction. A legacy `pending_payment` row still resolves through the old verify path.
- **Practice areas.** `lawyer_specialties` stores `years_experience` and `overview` for up to three areas per lawyer; search ranks by years in the matched area, and unstated years rank below stated ones.

## Flutterwave (dollar cards)

- **Why it exists:** Paystack rejects USD on this account, and the firm plan is priced in naira with a dollar equivalent for firms abroad (PD-034).
- **Keys:** `FLUTTERWAVE_PUBLIC_KEY`, `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_HASH`. All three are required; with any missing the pricing page hides the card option and `/api/webhooks/flutterwave` answers 503. Never ship with only some of them set — a missing hash would mean an unverified webhook.
- **Webhook:** register `https://directory.lawyard.org/api/webhooks/flutterwave`. v3 sends the secret hash in `verif-hash`; the route compares it in constant time before parsing, then re-verifies the transaction by our reference and refuses if the amount or currency differs from our row. Duplicate deliveries return 200 without granting twice.
- **Currency:** collections are initialised in USD. Flutterwave settles per the account's own arrangement — confirm whether settlement is USD or converted to naira before quoting a dollar figure to a firm.
- **Granting:** `lib/directory/entitlement-grant.ts` is the single place a completed payment becomes a tier. Both rails call it; do not add another copy. Every write is checked and throws — a rejected update must never look like a grant.
- **Tested 7 Dec 2026 against a stub** (`FLUTTERWAVE_API_BASE`): a $645.16 payment completed the transaction, put the firm on `premium` with 15 seats and a one-year term; a duplicate delivery returned 200 without moving the expiry; a payment whose amount differed was refused with 400 and the transaction marked failed. That run is what caught D34 — the chamber tier constraint rejected `premium` and the grant had been swallowing the error.

## Dollar card payments — not through Flutterwave

- **Rule:** dollar transactions are not taken through Flutterwave (`PD-037`, Tomide, 12 Dec 2026).
- **Where it is enforced:** `initializeFlutterwavePayment` refuses a `USD` charge before it reaches the network, and writes no transaction row. `BLOCKED_CURRENCIES` in `lib/api/flutterwave.ts` is the list; add to it rather than adding a second check somewhere else.
- **What the visitor sees:** the dollar button does not render (`cardRail` requires the currency to be supported), so the pricing page never offers a route that cannot complete.
- **What happens instead:** a foreign firm is invoiced. The ₦1,000,000 firm plan still converts at the stored rate for the invoice; the money simply does not travel through this rail.
- **If a dollar rail is chosen later**, replace the block list rather than deleting the guard, and keep the unit test that asserts no network call is made.

## Invoice bank details

- Invoices and invoice emails print transfer instructions only when these are set: `INVOICE_BANK_NAME`, `INVOICE_ACCOUNT_NUMBER`, and optionally `INVOICE_COMPANY_NAME` (the registered entity name).
- With any missing, the invoice omits the transfer block entirely. It must never fall back to a placeholder — a wrong account number on an invoice is worse than no instruction.

## Legal entity

- The operating company is **Lawyard Technologies Limited**, RC **9826002**, incorporated 2 September 2026, registered at 294 Herbert Macaulay Way, Sabo, Yaba, Lagos State.
- Payment providers verify against this entity, and settlement accounts must be in this name. Anything else — a trading name, an earlier company — will fail or settle to the wrong party.

## Payment account activation (Flutterwave)

- **The merchant is the company, the representative is a person.** Onboarding resolves the trading name from the CAC registration number (RC 9826002), then auto-fills the registered address and TIN before asking for anything else — so enter the RC, not a typed name, and do not fight the auto-filled fields.
- **The representative does not have to be a director.** "Business Representative Information" verifies the operator; "Shareholders/directors verification" verifies the register separately. A Lagos-resident operator plus an overseas director is a supported shape, which matters because address proof is only asked of the representative.
- **Identity comes from Mono**, a third-party widget. It keeps a "remember me" profile per person: the name is rendered from our form, but date of birth, phone and email come from the stored record and cannot be edited inside the widget. Never type test data into it — a mistyped date of birth becomes the saved profile and there is no undo on our side.
- **Address verification requires the string to match the document.** The value that passed was `39 Nnobi Street, Ikate, Lagos, 101283, Surulere, Lagos` — copied verbatim from a Moniepoint statement, keeping its spelling and its repeated city. `Nbobi` for `Nnobi`, or dropping `Ikate`, is enough to fail with no useful error.
- **Microfinance-bank statements are accepted** — "Bank statement" is one of the three verification types Mono offers, alongside utility bill and meter number. Rejections are about the document matching, not about the bank category.
- **Accepted document:** bank statement, last three months, in the representative's name, with the address printed on it. A Moniepoint statement of 45 pages covering 12 Sep–11 Dec 2026 is what verified.
- **What the checklist actually asks for:** BVN, NIN, international passport, Certificate of Incorporation, Memorandum of Association. **No corporate bank account is required at activation** — settlement is configured afterwards, and a statement in the company's name is the logical choice when it exists.

## Platform status — 12 Dec 2026

- **The application is offline.** Vercel answers **402 `DEPLOYMENT_DISABLED`** on both hosts (`directory.lawyard.org`, `preview.lawyard.org`) with a body reading "Payment required", so the account is billing-suspended rather than broken.
- **`www.lawyard.org` and the apex were pointed back at the WordPress install** (`box5547.bluehost.com`, 162.241.218.79) to keep the news site serving. That is the correct holding position: a working WordPress beats a dead new front end.
- **Consequences while it lasts:** newsroom invite links point at the directory host and fail; the admin surface is unreachable; nothing deployed since the suspension is public.
- **Restore order, strictly:** settle the Vercel account → confirm both hosts answer 200 → point `www` back to Vercel → watch for 72 hours before retiring WordPress. Re-pointing the domain before the deployment answers 200 removes the fallback.
- **The WordPress install is public again and its application password still works.** Until it is retired, treat `WP_APP_PASSWORD` as a live credential and rotate it at retirement rather than assuming the cutover disabled it.

