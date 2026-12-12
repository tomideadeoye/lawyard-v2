# Product decisions

> **GENERATED FILE — do not edit by hand.** Source of truth: `docs/data/decisions.json`.
> Regenerate: `pnpm run docs:render` · Gate: `pnpm run docs:check`.

A rule that lives only in a chat message gets re-litigated. Each row records what
was decided, who decided it, and why — so the next person can tell a deliberate
constraint from an accident.

## Active (34)

| # | Decision | Decided by | Date |
|---|---|---|---|
| `PD-001` | Until the WordPress migration completes, this application is the directory only and the news site stays on WordPress. | Tomide | 2026-11-21 |
| `PD-002` | A lawyer appears in search only when verification_status = 'verified'. | Tomide | 2026-11-21 |
| `PD-003` | A law-firm page publishes only when it is complete: name, 120+ character description, location, practice area, email or phone, and one image. | Tomide | 2026-11-21 |
| `PD-004` | A law firm may be registered by an administrator who is not a lawyer, and a member lawyer is not required to publish. | Tomide | 2026-11-21 |
| `PD-005` | The law-firm plan is ₦1,000,000 per year, flat, including up to 15 lawyer profiles. Lawyers under the plan pay no individual fee. | Tobi | 2026-11-24 |
| `PD-006` | A plan priced above zero but below ₦1,000 is treated as an unset placeholder: shown as "Pricing under review" and not purchasable. | Tomide | 2026-11-09 |
| `PD-007` | Advertising stays on the WordPress news site; the directory carries no ad slots. | Tomide | 2026-11-21 |
| `PD-010` | The target state is off WordPress. The news site migrates gradually, section by section, with WordPress serving anything not yet replaced. | Tobi (relayed by Tomide) | 2026-11-24 |
| `PD-011` | The news front end is restored and served on non-directory hosts (the *.vercel.app review host), while directory.lawyard.org keeps serving the marketplace. WordPress remains the public news site until its phase completes. | Tomide | 2026-11-24 |
| `PD-012` | A legislation is listed as sold only when its PDF exists; downloads are served through a signed URL to a buyer whose payment succeeded. | Tomide | 2026-11-25 |
| `PD-013` | Lawyers who signed up before listings could be saved receive a pending listing record, backfilled from their profile name and email; they appear publicly only after verification. | Tomide | 2026-12-05 |
| `PD-014` | Deleting an account must not cascade-delete its listing or verification history; both foreign keys are ON DELETE RESTRICT and erasure is an explicit, audited step. | Tomide | 2026-12-05 |
| `PD-015` | A nightly logical snapshot of every table is written to the private backups bucket while the project is on the free plan. | Tomide | 2026-12-05 |
| `PD-016` | The site moves off WordPress to the Next.js build, once the direct-posting, Slack and scraper workflows and the legacy database are connected. | Tobi | 2026-12-05 |
| `PD-017` | Regulatory Updates is the lead category: it occupies the top of the homepage and dominates what a first-time visitor sees, while general legal news is demoted. | Tobi | 2026-12-05 |
| `PD-018` | Sports Law is removed as a category; the categories are News, Opinions, Spotlights, Judgments and Corporate Posts. | Tobi | 2026-12-05 |
| `PD-019` | Lawyard is positioned globally, with no Nigeria or Africa restriction in any site or directory copy. The directory tagline is "Your trusted legal directory" and the platform describes itself as "a premium legal media and services platform". | Tobi | 2026-12-05 |
| `PD-020` | Advertising is sold as fixed, named slots at per-slot prices; an advertiser submits a banner sized to the slot and pays before it appears. | Tobi | 2026-12-05 |
| `PD-021` | A firm can switch recruitment mode on and off; candidates apply for a practice area and experience band with a cover letter and CV. | Tobi | 2026-12-05 |
| `PD-022` | Corporate legal teams can post a request for proposals — matter type, firm size, brief, document upload — and law firms respond with fee proposals. A user fee is charged to the company posting. | Tobi | 2026-12-05 |
| `PD-023` | Podcasts are audio-first and separate from Lawyard TV; TV mirrors the YouTube channel, and podcast items are audio versions of those interviews plus audio-only interviews. | Tobi | 2026-12-05 |
| `PD-024` | The jobs board is populated by scraping legal job postings across the target jurisdictions, from sources Daniel identifies. | Tobi | 2026-12-05 |
| `PD-025` | Public media (article covers, ad creatives, avatars, inline images) moves to Cloudflare R2 behind media.lawyard.org. Entitlement-gated files (paid legislation downloads, purchased products) stay in Supabase Storage private buckets. | Tomide | 2026-12-06 |
| `PD-026` | Basic includes practice areas, an introductory video, images and a claimable badge, but no direct contact through the site. Premium adds direct contact, links to the lawyer's own website and social profiles, and featured placement. | Tobi | 2026-12-05 |
| `PD-027` | Clients browse free but see at most two lawyer profiles; a paid client subscription unlocks every profile. The client price is not yet set. | Tobi | 2026-12-05 |
| `PD-028` | Lawyers list three practice areas, each with years of experience and an overview of work done in that area. Ranking for a client's search is by years in the practice area searched, not total experience. | Tobi | 2026-12-05 |
| `PD-029` | The platform is for discovery only. It does not hold client money, take a share of legal fees, or sit between a lawyer and a client. Revenue is listings and subscriptions. | Tobi | 2026-12-05 |
| `PD-030` | Stars and badges will come from Lawyard courses and certifications, but the pilot ships without them; the free/paid profile gate must work on its own. | Tobi | 2026-12-05 |
| `PD-031` | The new application is the system of record for articles; publishing happens through an ingest endpoint on it, and WordPress goes read-only during the transition and is then retired. | Tomide | 2026-12-05 |
| `PD-032` | External integrations authenticate with scoped, revocable tokens; the service-role key and shared WordPress application passwords are never handed to a third party. | Tomide | 2026-12-05 |
| `PD-033` | Lawyer accounts are paid from the first day: there is no free account. Basic is $50 a year, Premium is $100 a year, billed yearly, with a naira equivalent shown and payable for Nigerian users. | Tobi | 2026-12-05 |
| `PD-034` | The firm plan stays at ₦1,000,000 a year; a firm outside Nigeria pays the dollar equivalent. Flutterwave is added alongside Paystack for dollar, sterling and Canadian cards, converted at one stored rate. | Tobi | 2026-12-07 |
| `PD-036` | Roles live in auth `app_metadata`, never in `profiles.role`. A staff writer gets the `writer` role — write and submit, publish nothing — and is created only by invite. | Tomide | 2026-12-11 |
| `PD-037` | Dollar payments do not run through Flutterwave. The dollar CTA is off; a foreign firm is invoiced instead. | Tomide | 2026-12-12 |

## Proposed — awaiting a decision (2)

| # | Decision | Decided by | Date |
|---|---|---|---|
| `PD-008` | The directory opens as a founding-listings marketplace, not as a finished one: below 25 verified lawyers the homepage invites listings instead of publishing counts. | Engineering recommendation | 2026-11-24 |
| `PD-009` | An owner may preview their own draft firm page; the public sees a 404. | Engineering recommendation | 2026-11-21 |


## Detail

### PD-001 — Until the WordPress migration completes, this application is the directory only and the news site stays on WordPress.

- **Status:** active
- **Decided by:** Tomide
- **Why:** The split was taken to protect the marketplace from a premature cutover. It remains the current state; the target state is set by PD-010.
- **Applies to:** `app/(main) removed` · `app/page.tsx redirects to /directory` · `www.lawyard.org not attached to Vercel`

### PD-002 — A lawyer appears in search only when verification_status = 'verified'.

- **Status:** active
- **Decided by:** Tomide
- **Why:** The Verified badge has to mean something. A pending profile is a draft; the dashboard tells the lawyer why they are not visible instead of leaving them to guess.
- **Applies to:** `lib/directory/api.ts getLawyers` · `app/directory/dashboard/page.tsx`

### PD-003 — A law-firm page publishes only when it is complete: name, 120+ character description, location, practice area, email or phone, and one image.

- **Status:** active
- **Decided by:** Tomide
- **Why:** A page whose only content is a name cannot rank and cannot convert. Drafts stay editable, invisible in the index, search and sitemap.
- **Applies to:** `lib/directory/publishability.ts` · `chambers.published_at` · `app/directory/chamber` · `app/sitemap.ts`

### PD-004 — A law firm may be registered by an administrator who is not a lawyer, and a member lawyer is not required to publish.

- **Status:** active
- **Decided by:** Tomide
- **Why:** Firm administrators are often practice managers or marketing staff. Requiring a lawyer would exclude legitimate firms; the completeness gate covers the quality risk instead.
- **Applies to:** `lib/directory/publishability.ts`

### PD-005 — The law-firm plan is ₦1,000,000 per year, flat, including up to 15 lawyer profiles. Lawyers under the plan pay no individual fee.

- **Status:** active
- **Decided by:** Tobi · WhatsApp, 24 Nov 2026
- **Why:** Client instruction: "put N1m per year, we will review it later if necessary. No fees for individual lawyers under the law firm plan." The fee is a firm subscription, not a per-seat price.
- **Applies to:** `plans.price (chamber Premium)` · `components/directory/seat-checkout.tsx` · `app/directory/pricing/page.tsx`

### PD-006 — A plan priced above zero but below ₦1,000 is treated as an unset placeholder: shown as "Pricing under review" and not purchasable.

- **Status:** active
- **Decided by:** Tomide
- **Why:** The plans table still carries dollar-era figures. Selling a 365-day premium listing for ₦2 is worse than selling nothing, and the guard releases automatically once real naira prices land.
- **Applies to:** `app/directory/pricing/page.tsx`

### PD-007 — Advertising stays on the WordPress news site; the directory carries no ad slots.

- **Status:** active
- **Decided by:** Tomide
- **Why:** Ad revenue depends on editorial traffic, which remains on WordPress. Ad slot components exist for a future direct-sold offer but are not wired into marketplace pages.
- **Applies to:** `public/ads.txt` · `components/ads`

### PD-010 — The target state is off WordPress. The news site migrates gradually, section by section, with WordPress serving anything not yet replaced.

- **Status:** active
- **Decided by:** Tobi (relayed by Tomide)
- **Why:** A single big-bang cutover carries a media migration, an 11k-URL redirect map, ad re-integration and an untested editorial surface at once. Gradual migration keeps every step reversible and lets one section prove itself before the next moves.
- **Applies to:** `docs/WORDPRESS-MIGRATION.md` · `docs/CUTOVER.md` · `docs/plans/media-storage.jsonl`

### PD-011 — The news front end is restored and served on non-directory hosts (the *.vercel.app review host), while directory.lawyard.org keeps serving the marketplace. WordPress remains the public news site until its phase completes.

- **Status:** active
- **Decided by:** Tomide
- **Why:** The client asked to see the new news website. Serving it by host keeps the directory untouched and avoids a second public, indexable news site.
- **Applies to:** `app/(main) restored` · `app/page.tsx removed` · `docs/WORDPRESS-MIGRATION.md Phase 0`

### PD-012 — A legislation is listed as sold only when its PDF exists; downloads are served through a signed URL to a buyer whose payment succeeded.

- **Status:** active
- **Decided by:** Tomide
- **Why:** The shop previously showed a price and delivered a placeholder download link. Selling something undeliverable costs more trust than an item marked 'Coming soon'.
- **Applies to:** `legislations table` · `app/api/legislations/[slug]/download` · `app/(main)/shop` · `app/actions/shop.ts`

### PD-013 — Lawyers who signed up before listings could be saved receive a pending listing record, backfilled from their profile name and email; they appear publicly only after verification.

- **Status:** active
- **Decided by:** Tomide
- **Why:** The product rejected their save while telling them it succeeded. Their account and intent are real, but no SCN or year of call was ever captured, so verification cannot be asserted on their behalf.
- **Applies to:** `public.lawyers` · `supabase/migrations/20261126000003_listing_continuity.sql`

### PD-014 — Deleting an account must not cascade-delete its listing or verification history; both foreign keys are ON DELETE RESTRICT and erasure is an explicit, audited step.

- **Status:** active
- **Decided by:** Tomide
- **Why:** Verification is evidence of a check performed on a person. A cascade turns an account deletion into silent destruction of the moderation record.
- **Applies to:** `public.lawyers` · `public.lawyer_verifications`

### PD-015 — A nightly logical snapshot of every table is written to the private backups bucket while the project is on the free plan.

- **Status:** active
- **Decided by:** Tomide
- **Why:** The free plan provides neither daily backups nor PITR, and rows have been lost before. The snapshot is a stopgap until a paid plan is justified.
- **Applies to:** `scripts/snapshot-data.mjs` · `storage.backups`

### PD-016 — The site moves off WordPress to the Next.js build, once the direct-posting, Slack and scraper workflows and the legacy database are connected.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Tobi approved the move on 2026-12-05. The reason is one user database: WordPress users, directory users and corporate-post authors are currently separate.
- **Applies to:** `WordPress (legacy)` · `app/(main)` · `docs/WORDPRESS-MIGRATION.md`

### PD-017 — Regulatory Updates is the lead category: it occupies the top of the homepage and dominates what a first-time visitor sees, while general legal news is demoted.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Regulatory and commercial-awareness content is the product's reason to exist; court-reporting news is not. The Slack publisher selects this category on every regulatory post.
- **Applies to:** `app/(main)/page.tsx` · `supabase articles.category`

### PD-018 — Sports Law is removed as a category; the categories are News, Opinions, Spotlights, Judgments and Corporate Posts.

- **Status:** active
- **Decided by:** Tobi
- **Why:** The sports-law beat no longer has a dedicated writer. Retired categories keep working links through redirects.
- **Applies to:** `app/(main)/category` · `navigation`

### PD-019 — Lawyard is positioned globally, with no Nigeria or Africa restriction in any site or directory copy. The directory tagline is "Your trusted legal directory" and the platform describes itself as "a premium legal media and services platform".

- **Status:** active
- **Decided by:** Tobi
- **Why:** A visitor from India or Indonesia must not conclude the site is only for Nigeria. Target markets are Nigeria, UK, US and Canada, with UK and Canada first.
- **Applies to:** `app/directory/page.tsx` · `site copy`

### PD-020 — Advertising is sold as fixed, named slots at per-slot prices; an advertiser submits a banner sized to the slot and pays before it appears.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Tobi wants predictable inventory and pricing he sets himself, without the intrusive ad networks Nigerian news sites use.
- **Applies to:** `ad_slots` · `ad_events`

### PD-021 — A firm can switch recruitment mode on and off; candidates apply for a practice area and experience band with a cover letter and CV.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Firms recruit continuously and have no way to signal it. The application is structured so it is comparable across candidates.
- **Applies to:** `chambers` · `new recruitment tables`

### PD-022 — Corporate legal teams can post a request for proposals — matter type, firm size, brief, document upload — and law firms respond with fee proposals. A user fee is charged to the company posting.

- **Status:** active
- **Decided by:** Tobi
- **Why:** In-house teams currently find counsel through calls and forwarded contacts. A posted brief is the workflow they already run, and the fee is the revenue model.
- **Applies to:** `corporate profiles` · `new RFP tables`

### PD-023 — Podcasts are audio-first and separate from Lawyard TV; TV mirrors the YouTube channel, and podcast items are audio versions of those interviews plus audio-only interviews.

- **Status:** active
- **Decided by:** Tobi
- **Why:** The podcast category was created for audio. Episodes that exist only as video belong on TV.
- **Applies to:** `app/(main)/podcasts` · `podcasts table`

### PD-024 — The jobs board is populated by scraping legal job postings across the target jurisdictions, from sources Daniel identifies.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Manual aggregation does not scale across six countries. The source list is the dependency, not the scraper.
- **Applies to:** `new jobs pipeline`

### PD-025 — Public media (article covers, ad creatives, avatars, inline images) moves to Cloudflare R2 behind media.lawyard.org. Entitlement-gated files (paid legislation downloads, purchased products) stay in Supabase Storage private buckets.

- **Status:** active
- **Decided by:** Tomide
- **Why:** Public media is read-heavy and has no per-user permission, so egress — not storage — is the cost driver. R2 charges none ($0.015/GB-month). Supabase Pro includes 250 GB egress then $0.09/GB, and image transformations cost $5 per 1,000 origin images: the wrong shape for 10k covers read by crawlers. Supabase still wins where RLS and signed URLs are the feature — paid downloads already gate through it. The split costs one SDK and one backup path; R2 is S3-compatible, so it is reversible. Volume stays unmeasured until M0.1. Settled 2026-12-06: Tomide agreed.
- **Applies to:** `docs/plans/media-storage.jsonl M0.3, M1.1, M2.x` · `supabase storage buckets` · `app/directory/legislations download route`

### PD-026 — Basic includes practice areas, an introductory video, images and a claimable badge, but no direct contact through the site. Premium adds direct contact, links to the lawyer's own website and social profiles, and featured placement.

- **Status:** active
- **Decided by:** Tobi
- **Why:** The tier difference is visibility and contact, not the quality of the listing. Basic keeps a lawyer discoverable; Premium lets a client reach them.
- **Applies to:** `plans` · `lawyers.subscription_tier` · `lawyer contact form`

### PD-027 — Clients browse free but see at most two lawyer profiles; a paid client subscription unlocks every profile. The client price is not yet set.

- **Status:** active
- **Decided by:** Tobi
- **Why:** A free client still sees that the directory is real, but cannot assemble a shortlist without paying. Two is low enough to be useless for comparison.
- **Applies to:** `plans` · `app/directory/search`

### PD-028 — Lawyers list three practice areas, each with years of experience and an overview of work done in that area. Ranking for a client's search is by years in the practice area searched, not total experience.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Tobi's illustration: ten years in energy does not outrank five years in litigation when the client is looking for litigation. The overview is the check on inflated claims.
- **Applies to:** `lawyer_specialties` · `lawyers`

### PD-029 — The platform is for discovery only. It does not hold client money, take a share of legal fees, or sit between a lawyer and a client. Revenue is listings and subscriptions.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Nigerian legal ethics forbid an intermediary between a lawyer and a client. Charging a lawyer to be listed is not intermediation; retaining a client's payment for legal work is.
- **Applies to:** `service_requests` · `app/directory/actions/service-requests.ts`

### PD-030 — Stars and badges will come from Lawyard courses and certifications, but the pilot ships without them; the free/paid profile gate must work on its own.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Courses and partnerships are not ready. Ranking and the client paywall cannot wait for them.
- **Applies to:** `lawyers` · `courses`

### PD-031 — The new application is the system of record for articles; publishing happens through an ingest endpoint on it, and WordPress goes read-only during the transition and is then retired.

- **Status:** active
- **Decided by:** Tomide
- **Why:** Approving in Slack currently publishes to WordPress first, so WordPress is still in the write path and the new app is a mirror. One publish path removes the round trip and lets the old site be retired without breaking the editorial workflow.
- **Applies to:** `app/api/slack/interactions/route.ts` · `lib/wordpress.ts` · `lib/wordpress-sync.ts`

### PD-032 — External integrations authenticate with scoped, revocable tokens; the service-role key and shared WordPress application passwords are never handed to a third party.

- **Status:** active
- **Decided by:** Tomide
- **Why:** An integration token that can post articles must not also be able to read every table. Scope limits the damage of a leak and makes revocation a single action.
- **Applies to:** `app/api` · `docs/OPERATIONS.md`

### PD-033 — Lawyer accounts are paid from the first day: there is no free account. Basic is $50 a year, Premium is $100 a year, billed yearly, with a naira equivalent shown and payable for Nigerian users.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Tobi, 2026-12-05: "no registration for free — let's get them to pay from the first day". The directory earns from listings, not from legal fees.
- **Applies to:** `plans` · `transactions` · `app/directory/pricing`

### PD-034 — The firm plan stays at ₦1,000,000 a year; a firm outside Nigeria pays the dollar equivalent. Flutterwave is added alongside Paystack for dollar, sterling and Canadian cards, converted at one stored rate.

- **Status:** active
- **Decided by:** Tobi
- **Why:** Tobi, 2026-12-07: "You can implement no 3 if easier. Yes, still use N1m and let a foreign firm pay the Dollar equivalent." Paystack rejects USD on the account (tested), so a second rail is required to collect anything but naira.
- **Applies to:** `plans` · `app_settings` · `app/directory/pricing` · `lib/pricing/fx`

### PD-036 — Roles live in auth `app_metadata`, never in `profiles.role`. A staff writer gets the `writer` role — write and submit, publish nothing — and is created only by invite.

- **Status:** active
- **Decided by:** Tomide
- **Why:** Publishing was gated on `role === 'admin'`, so the only way to let a writer post was to hand them coupons, payouts and lawyer verification. `profiles.role` could not be the fix: it is editable by the account that owns the row, and a client account was able to set its own role to admin in one request. `app_metadata` is written only by the service role, which makes it the one place a role can be trusted.
- **Applies to:** `roles` · `auth` · `newsroom`

### PD-037 — Dollar payments do not run through Flutterwave. The dollar CTA is off; a foreign firm is invoiced instead.

- **Status:** active
- **Decided by:** Tomide
- **Why:** Tomide, 2026-12-12: "usd transactions are not to be done with flutterwave". The rail is already the only thing that could charge a card in dollars, so the rule is enforced where the charge is created — `initializeFlutterwavePayment` refuses USD before it reaches the network — and the pricing page stops drawing a button that would dead-end.
- **Applies to:** `payments` · `flutterwave` · `pricing`

### PD-008 — The directory opens as a founding-listings marketplace, not as a finished one: below 25 verified lawyers the homepage invites listings instead of publishing counts.

- **Status:** proposed
- **Decided by:** Engineering recommendation
- **Why:** The alternative is advertising an inventory that does not exist. Honest scarcity recruits suppliers; invented numbers destroy trust once checked.
- **Applies to:** `app/directory/page.tsx`

### PD-009 — An owner may preview their own draft firm page; the public sees a 404.

- **Status:** proposed
- **Decided by:** Engineering recommendation
- **Why:** Owners need to see what they are publishing. Leaving drafts publicly addressable would expose thin pages to crawlers and reviewers.
- **Applies to:** `app/directory/chamber/[id]/page.tsx` · `lib/directory/api.ts`
