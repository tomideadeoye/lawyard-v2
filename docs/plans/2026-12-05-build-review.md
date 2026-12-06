# Build review — 5 December 2026

Review of the Next.js build with Tobi. Decisions are recorded as PD-016 to PD-024
in `docs/data/decisions.json`; this page is the working order that follows from
them.

## What was approved

- Moving the main site off WordPress onto this build.
- The directory as the single user database: one account for a lawyer, a firm,
  a corporate legal team or a client.
- A cleaner, less "AI-built" look with fewer categories.

## Pricing and access

Agreed in the follow-up session (the same meeting, after the break):

- **Lawyers pay before they have an account.** No free tier.
- **Basic — $50 a year:** practice areas, introductory video, images, claimable
  badge. Discoverable, but **not contactable through the site**.
- **Premium — $100 a year:** everything in Basic, plus direct contact, links to
  the lawyer's own website and social profiles, and featured placement.
- **Nigerian users see the dollar figure and a naira equivalent**, and pay in
  naira. Everyone else pays in dollars.
- **Clients browse free but see at most two lawyer profiles.** A paid client
  subscription unlocks all profiles. The client price is still to be set.
- **Each lawyer lists three practice areas**, each with years of experience and
  an overview of the work done. Search ranks by **years in the practice area
  searched**, not total experience.
- **Stars and badges** will later come from Lawyard courses and certifications;
  the pilot ships without them.
- **Discovery only.** No client money held, no share of legal fees, no position
  between a lawyer and a client. Nigerian legal ethics forbid intermediation;
  the revenue is listing and subscription fees.
- The firm plan stays at **₦1,000,000 a year, charged per firm and not per lawyer**,
  covering up to 15 lawyer profiles (PD-005). The figure is due reconfirmation now
  that the platform is not Nigeria-only, as is the currency a firm outside Nigeria
  is quoted in.

This replaces the earlier free-signup-and-verify model. It also conflicts with
the booking fee currently charged on service requests (D25) and with the seeded
plan prices (D26), which have to be rebuilt before any of it can be sold.

## Workstreams

### 1. Migration, publishing endpoint and access (blocking everything else)

The site currently reads WordPress and publishes back to it: approving an article
in Slack calls `publishArticleToWordPress`, then marks the row published. WordPress
is still in the write path, so the new app is not yet the system of record.

**The endpoint decision.** Give Shefiu's automation a first-class write endpoint on
this app and WordPress falls out of the path entirely. It is the right fix, and it
is needed anyway for our own Slack approval, which today goes to WordPress first.

Two shapes, in order of preference:

1. **Native ingest — `POST /api/ingest/articles`.** Bearer token, JSON body:
   `title`, `slug`, `content`, `excerpt`, `category`, `status` (draft, publish,
   scheduled), `scheduled_at`, `featured_image` (URL), `author`, `tags`, plus an
   idempotency key (`source_id` or source URL) so a re-run cannot duplicate a post.
   Same handler backs the Slack approval buttons, so there is one publish path.
2. **WordPress-compatible shim — `POST /api/wp/v2/posts`.** Accepts the WP REST
   payload and Basic auth, so Shefiu's workflow changes only its base URL and
   password. Thin adapter over the same handler. Keep it only if repointing his
   automation is expensive; otherwise it is a compatibility layer we carry forever.

Caveats that decide the work:

- **Categories change.** WP category IDs do not map to News / Opinions /
  Spotlights / Judgments / Regulatory Updates / Corporate Posts; the ingest body
  should take a slug, and unknown slugs must fail loudly rather than silently
  filing a post under News.
- **Media.** If the automation uploads to the WordPress media library, images
  must move to Supabase Storage or be mirrored from their URL; the WP
  `wp-content/uploads` path dies at cutover.
- **Scheduled posts and drafts.** WordPress' scheduler does not exist here; a cron
  must publish scheduled rows, and drafts must never be publicly readable.
- **Idempotency.** The existing one-way sync is additive and slug-based. An ingest
  endpoint needs the same guarantee or a re-run duplicates the archive.
- **Auth.** A scoped, revocable integration token hashed at rest. Never the
  service-role key, never a shared WordPress application password. Log failures to
  `app_errors` and rate-limit the endpoint.

**What we need from Shefiu**

- **Brevo:** a dedicated API key for this app rather than his master key, the
  newsletter and transactional list IDs, template IDs if he uses them, who owns
  the sending domain and its DKIM/SPF records, and the consent basis for every
  list (double opt-in or imported consent). The app already sends transactional
  mail through Brevo and adds signups to a list, so both sides must agree which
  list is which.
- **The AI workflow:** where it runs, what feeds it, its output schema, and
  whether it posts to WordPress REST directly or only through Slack approval.
- **The scrapers:** host, schedule, output format, and how images are attached.
- **Slack:** app ID, signing secret, bot token, channel IDs, and the interactions
  URL — it must point at the new domain, or every approval button 404s on cutover.
- **Media:** whether images are uploaded to WordPress or passed as URLs.

**What we need from Daniel**

- The legacy WordPress database export, the book database, and how staff writers
  publish directly, so those routes are reproduced rather than lost.

**What we do**

- Build the ingest endpoint and point the Slack approval at it.
- Import existing content once, keep the read-only sync as a fallback until
  cutover, and build the redirect map for indexed URLs.

Until these land, the WordPress install stays live and read-only during the
transition.

### 2. Content and positioning

- **Regulatory Updates as the lead category.** It sits above general news on the
  homepage and dominates the first screen. The Slack publisher selects it on
  every regulatory post.
- **Retire Sports Law.** Categories become News, Opinions, Spotlights, Judgments,
  Corporate Posts, with redirects from the retired one.
- **Remove every geographic restriction.** Directory tagline becomes "Your
  trusted legal directory"; the platform describes itself as "a premium legal
  media and services platform". Target markets are Nigeria, the UK, the US and
  Canada, with the UK and Canada first.

### 3. Advertising

Fixed slots, sold at prices Tobi sets, with a self-serve submission and payment:

| Slot | Where | Notes |
|---|---|---|
| Header banner | Right of the logo | Highest value; seen on every page |
| Top strip | Three slots in the row above the legislation thumbnails | Legislation thumbnails shrink to make the room |
| Homepage strip | Between the lead image and the recent-articles list | One stretched rectangle |
| Post footer | Below the comments | One stretched rectangle |

Advertisers submit a banner sized to the slot, choose a category (for example an
entertainment-law event under News) and pay before publication. Nothing may push
content down or interrupt reading — that is the standard Tobi set.

The next deliverable is the exact slot list, with dimensions, for Tobi to price.

### 4. Directory product

- **Recruitment mode (firm side).** A toggle on the firm dashboard. When on,
  candidates apply for a practice area and an experience band (0–1, 2–3, 3–5,
  5–7 years), with a cover letter and a CV.
- **Request for proposals (corporate side).** A corporate legal team posts the
  matter type, firm size, a brief and an optional uploaded RFP document; firms
  respond with fee proposals. The company pays a user fee to post.
- **Five seeded firms.** About five firms that supported Lawyard receive a free
  page and their login details. No one is contacted until the list and the
  wording are approved.

### 5. Jobs board

Populated by scraping legal job postings across Nigeria, Ghana, South Africa,
the UK, the US and Canada. **Dependency:** Daniel's list of the ten most relevant
sources per jurisdiction. The scraper is not the hard part.

### 6. Media

- **Podcasts** are audio-first: links to Spotify and other platforms, for audio
  versions of TV interviews and for audio-only interviews.
- **Lawyard TV** mirrors the YouTube channel.
- Previews must render the same way on both.

### 7. Editing copy

Tobi wants to correct text across the site himself during late December and
early January. The smallest useful version is an admin editor over the strings
that actually appear, not a general-purpose CMS.

## Action items

| # | Item | Owner | Depends on | Status |
|---|---|---|---|---|
| 1 | Finish end-to-end tests: lawyer save → verification → admin approval → search; firm publish gate; client inquiry/booking; admin queue | Us | — | in progress |
| 2 | Regulatory Updates category, leading the homepage; brief the Slack publisher | Us | — | built; Slack brief pending |
| 3 | Remove Sports Law, redirect the retired category | Us | — | built and redirect verified |
| 4 | Global copy sweep — "Your trusted legal directory", no geography | Us | — | not started |
| 5 | Ad slots built, dimensions documented, list sent to Tobi | Us | — | not started |
| 6 | Advertiser self-serve submission and payment | Us | 5, Tobi's prices | blocked on pricing |
| 7 | Build `POST /api/ingest/articles` and point Slack approval at it (D30) | Us | — | built and tested; Shefiu repoint pending |
| 7a | Brevo: dedicated API key, list IDs, sending domain, consent basis | Shefiu + us | Shefiu's cooperation | blocked on access |
| 7b | Repoint the Slack app's interactions URL at the new domain | Us + Shefiu | 7 | blocked on access |
| 8 | Import legacy content, books and staff-writer posts; redirect map | Us + Daniel | Daniel's export | blocked on access |
| 9 | Firm recruitment mode | Us | — | not started |
| 10 | Corporate request-for-proposal workflow | Us | — | not started |
| 11 | Jobs board scraper | Us | Daniel's source list | blocked on sources |
| 12 | Admin editor for site copy | Us | — | not started |
| 13 | Podcast/TV split and working previews | Us | — | not started |
| 14 | Seed five supporting firms, then send login details | Us | Tomide's approval | not started |
| 15 | Send the shared Google Doc: pricing, tiers, copy, open questions, split by who answers | Tomide | Tobi's answers | sheet built and shared 2026-12-06 |
| 16 | Lawyer plans rebuilt: Basic $50 / Premium $100 yearly, naira equivalent (D26) | Us | Tobi's naira figure | built; naira price pending |
| 17 | Pay before account completion; Premium-only direct contact | Us | 16 | contact gate built; pay-first onboarding pending |
| 18 | Remove the service-request booking fee (D25) | Us | — | built |
| 19 | Per-area years and overview on practice areas; rank by searched area (D27) | Us | — | built |
| 20 | Client paywall: two free profiles, paid unlocks the rest | Us | Tobi's client price | blocked on pricing |
| 21 | Ad slot prices; client subscription price | Tobi | 5 / 20 | waiting |

## Open questions

1. **Client subscription price.** The free/paid split is agreed (two profiles
   free); the amount is not.
2. **Ad slot prices.** Tobi sets them once he has the slot list and dimensions.
3. **Premium feature boundary.** Basic has no direct contact, Premium does —
   confirm whether a Basic lawyer may still receive inquiries through the site
   at all, or only in-app messages that the client can send.
4. **Naira pricing.** Confirm whether the naira figure is fixed or recalculated,
   and how it is displayed at checkout.
5. **Access.** Shefiu's workflow documentation and Daniel's database export.
6. **Job sources.** Daniel's top-ten list per jurisdiction.
7. **RFP revenue.** Agreed in principle in the first session, but a user fee on
   corporate posts sits close to the intermediation line that PD-029 draws.
   Confirm before building it.

## The shared document

Tobi asked for every outstanding text, number and decision in one Google Doc and
will edit it directly between Sunday evening and Monday afternoon. It is the
blocking deliverable: pricing, tier features, copy and the open questions above
all go in it, separated by who answers — Tobi, Shefiu or Daniel.

## Suggested order

1. **Send the shared document today** — pricing, tiers, copy and the questions
   above, split by who answers. Tobi reviews Sunday evening to Monday afternoon.
2. **Finish directory testing** against the free model that exists now, then
   adapt it: a lawyer must be able to save, be verified and appear in search; a
   firm must publish and appear in the chamber list.
3. **Rebuild plans and the paywall**: Basic/Premium yearly, naira equivalent,
   payment before account completion, Premium-only contact. Remove the booking
   fee (D25).
4. **Regulatory Updates category, Sports Law removal, global copy sweep** —
   small, and they change what every visitor sees.
5. **Per-area years and overview, and ranking by the searched area** (D27).
6. **Ad slots, dimensions and the list to Tobi**; advertiser flow once prices
   come back.
7. **Migration plumbing** with Shefiu and Daniel, then cutover.
8. **Recruitment mode, RFP (after the intermediation question), jobs board,
   copy editor.**
9. **Seed the five firms** once their pages can be completed without our help.
