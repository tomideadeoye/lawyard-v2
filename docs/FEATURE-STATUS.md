# Lawyard v2 — Feature Status Board

> **GENERATED FILE — do not edit by hand.** Source of truth: `docs/data/features.json`, `docs/data/defects.json`,
> `docs/data/changeset.json`, `docs/data/questions.json`.
> Regenerate: `pnpm run docs:render` · Gate: `pnpm run docs:check`.
>
> Reconciled from README §Status, `CHANGELOG.md`, `docs/features.md`, `HANDOFF.md` §6 (12 Sep decisions).
> **Re-verified against the codebase: 2026-12-06** — after the 12 Sep changeset shipped (`164510d`).
> Replaces the README status table and `docs/features.md` as the source of truth for "is it built?".

## Legend

| Mark | Meaning |
|---|---|
| ✅ | Shipped — verified present + wired in code |
| 🟡 | Partial — exists but incomplete (URL-only, hardcoded, missing piece) |
| 🟦 | Scaffolded — route/dir exists but empty (stub) |
| 🔴 | Not started |
| 💬 | Spec'd only — agreed in the 12 Sep call, not built |
| 🗑 | Built but marked for removal (12 Sep decision) |
| ❓ | Needs verification / confirm with Tobi |
| ⏸ | Parked — decided not to build |

## 1. Shipped ✅

| Feature | Evidence / notes |
|---|---|
| Auth — email/password, Google OAuth, magic link, password recovery | `app/directory/login` · `components/directory/auth` · `lib/auth/oauth-account.ts` |
| Account settings — profile, password, email change, delete | `app/directory/dashboard/settings/page.tsx` · `components/directory/dashboard/EmailChangeDialog.tsx` · `components/directory/dashboard/DeleteAccountDialog.tsx` |
| Branded auth emails (Brevo auth hook) | `app/api/auth/hook/route.ts` — Verify URLs always built on NEXT_PUBLIC_SUPABASE_URL (fixed in 05caa76). |
| Turnstile CAPTCHA on auth flows | `components/directory/auth/TurnstileWidget.tsx` |
| Lawyer multi-step profile wizard | `components/directory/forms/LawyerForm.tsx` · `components/directory/forms/FormStep.tsx` |
| Working-hours editor | `components/directory/forms/listing/WorkingHoursEditor.tsx` · `components/directory/forms/LawyerForm.tsx` |
| Gallery upload | `components/directory/forms/listing/GalleryUpload.tsx` · `components/directory/forms/LawyerForm.tsx` |
| FAQs, social links, awards, publications, memberships | `supabase/migrations/20260617000001_extend_lawyers_table.sql` · `components/directory/forms/listing/FaqEditor.tsx` · `components/directory/forms/listing/SocialLinksEditor.tsx` |
| Law Firm (chamber) management + public page, full parity | `app/directory/chamber/[id]/page.tsx` · `app/directory/dashboard/chamber/page.tsx` · `app/directory/dashboard/chamber/chamber-form.tsx` — Hours, FAQs, gallery, intro video all render on the public page. |
| Chamber site-admin role + press-release publishing | `supabase/migrations/20261016000007_chamber_admins.sql` · `app/directory/actions/press-releases.ts` · `app/directory/dashboard/chamber/publish-press-release-form.tsx` |
| Search — specialty, location, rating, price + keyword | `app/directory/search/page.tsx` · `components/directory/search/SearchFilters.tsx` |
| Featured-first ranking + Featured badge | `lib/directory/api.ts` · `components/directory/LawyerCard.tsx` |
| Lawyer public profile page | `app/directory/lawyer/[id]/page.tsx` |
| Reviews — submit, display, auto-rating | `components/directory/ReviewsSection.tsx` |
| Client inquiries inbox | `app/directory/dashboard/inquiries/page.tsx` · `app/directory/actions/inquiries.ts` |
| Service requests — structured + payable | `app/directory/actions/service-requests.ts` · `app/directory/lawyer/[id]/ServiceRequestForm.tsx` · `supabase/migrations/20261016000003_service_requests.sql` — ₦5,000 booking fee seeded in app_settings; confirmed by the Paystack webhook. |
| Bookings dashboard | `app/directory/dashboard/bookings/page.tsx` · `app/directory/dashboard/bookings/bookings-client.tsx` |
| Lawyard Lens courses + subscriber discount | `app/directory/lens/page.tsx` · `app/directory/lens/[slug]/page.tsx` · `app/directory/actions/courses.ts` · `supabase/migrations/20261016000006_lens_courses.sql` — AI Governance seeded ₦200k, ₦150k for directory subscribers; Paystack checkout. |
| Content Studio — articles + podcasts | `components/directory/forms/PublishArticleForm.tsx` · `components/directory/forms/PublishPodcastForm.tsx` |
| Post caps + credit ledger | `lib/directory/publishing.ts` · `app/directory/actions/publishing.ts` · `app/directory/dashboard/publish/PublishQuotaBanner.tsx` · `supabase/migrations/20261016000002_post_caps_and_credits.sql` — Free 1 lifetime → paid 3/month → ₦20,000 extra-post credits. |
| Published articles surface on /directory/insights | `app/directory/insights/page.tsx` |
| Intro video — premium-gated, upload or external URL | `app/directory/actions/upload-intro-video.ts` · `components/directory/forms/listing/IntroVideoField.tsx` · `supabase/migrations/20261016000004_intro_videos_bucket.sql` — Supabase storage bucket (25MB cap) rather than R2; external YouTube/Vimeo URL accepted too. |
| Private pricing — hide the number, keep the section | `supabase/migrations/20261016000001_add_hide_price_to_lawyers.sql` · `components/directory/forms/LawyerForm.tsx` · `app/directory/lawyer/[id]/page.tsx` — Profile renders 'Contact for pricing'; search cards have no price field, so the toggle is moot there. |
| Slack editorial workflow (articles, podcasts, corporate posts, PR) | `lib/slack.ts` · `app/api/slack/interactions/route.ts` |
| WordPress publishing + media/tags/categories sync | `lib/wordpress.ts` |
| Coupon-gated article publishing | `app/directory/actions/content.ts` · `components/ui/coupon-input.tsx` |
| Corporate posts — 3 tiers, Paystack, admin review, scheduling | `app/directory/corporate-posts/page.tsx` · `app/directory/corporate-posts/submit/page.tsx` · `app/actions/corporate-posts.ts` |
| Paystack payments + webhook (HMAC-SHA512) | `lib/api/paystack.ts` · `app/directory/api/webhooks/paystack/route.ts` |
| Plans table (DB-managed pricing) | `app/directory/actions/plans.ts` · `supabase/migrations/20260628000001_create_plans_table.sql` — Mechanism works; the seeded values are dollar-era — see D1. |
| Coupons — server-side enforced + admin UI | `app/admin/coupons/page.tsx` · `app/actions/validate-coupon.ts` |
| Subscription expiry cron | `app/directory/api/cron/expire-subscriptions/route.ts` |
| Verification flow (admin review) + Verified badge on cards | `app/admin/verifications/verifications-table.tsx` · `components/directory/LawyerCard.tsx` |
| Per-lawyer analytics — profile views, 14-day sparkline, inquiry trends | `components/directory/dashboard/AnalyticsSparkline.tsx` · `app/directory/actions/analytics.ts` |
| Admin suite — lawyers, content, subscribers, settings, transactions, pipeline | `app/admin/page.tsx` · `app/admin/lawyers/page.tsx` · `app/admin/pipeline/actions.ts` |
| Route restructure (clean URLs) + middleware subdomain routing | `middleware.ts` |
| Error boundary — root + directory | `app/error.tsx` · `app/directory/error.tsx` |
| Auth UX polish — password toggles, forgot-password modal, email footer | `components/directory/auth` |
| House ads — database-backed slots with admin CRUD | `supabase/migrations/20261121000001_ad_slots.sql` · `lib/ads.ts` · `components/ads/ad-slot.tsx` · `app/admin/ads/page.tsx` — Four placements (article-before, article-after, footer-banner, sidebar), flight windows, weights, intrinsic size for CLS. Creatives live in `ad_slots`, edited at /admin/ads — replaces the WordPress theme ad slots. The AdSense unit is not carried over; `ads.txt` keeps the publisher authorised (see docs/OPERATIONS.md §1). |
| Ad delivery counters — impressions, clicks, CTR | `supabase/migrations/20261121000002_ad_events.sql` · `app/ads/click/[id]/route.ts` · `app/api/ads/impression/route.ts` · `components/ads/ad-beacon.tsx` · `app/admin/ads/page.tsx` — Impressions on viewport intersection (once per creative per session), clicks in a redirect route, daily rollup in `ad_events` via a SECURITY DEFINER function. 7/28-day figures on /admin/ads. First-party and unfiltered — directional, not audited. |
| Law-firm results in search — All / Lawyers / Law Firms | `app/directory/search/page.tsx` · `components/directory/FirmCard.tsx` · `components/directory/search/SearchFilters.tsx` · `lib/directory/api.ts` — Firms match on keyword, location and canonical `chamber_specialties`, so a tagline cannot hide a practice area. The sidebar was rebuilt on theme tokens with visible inputs, a mobile disclosure and an active-filter count; the dead Experience Level filter is gone and Price Range sends the real `cheap|economy|moderate|ultra_high` values. |
| Firm publishing — articles and podcasts attach to a firm page | `app/directory/actions/content.ts` · `lib/directory/firms.ts` · `components/directory/forms/PublishArticleForm.tsx` · `components/directory/forms/PublishPodcastForm.tsx` · `app/directory/chamber/[id]/page.tsx` · `app/directory/dashboard/chamber/page.tsx` · `supabase/migrations/20261206000003_firm_posts_and_podcasts.sql` · `supabase/migrations/20261206000004_backfill_firm_authored_posts.sql` — Publish-as is validated server-side; a non-staff user who manages one firm defaults to it, while platform staff are never auto-filed. Firm pages show published articles and podcasts, and the firm dashboard lists Content Studio posts beside press releases. Existing posts by a single-firm author were backfilled; multi-firm owners stay unattached rather than guessed. |
| Native article ingest endpoint | `app/api/ingest/articles/route.ts` · `lib/articles/ingest.ts` · `scripts/ingest-token.mjs` · `supabase/migrations/20261206000005_article_ingest.sql` — Scoped, hashed, revocable tokens; idempotent by source id or URL; per-field validation; scheduled rows publish through the hourly function. WordPress mirroring is opt-in via PUBLISH_TO_WORDPRESS. |
| Regulatory Updates category | `app/(main)/page.tsx` · `app/(main)/insights/page.tsx` · `app/(main)/category/[slug]/page.tsx` · `components/Header.tsx` · `components/Footer.tsx` · `next.config.js` — Leads the homepage when it has copy, appears first in the Insights tabs and in navigation, and has an empty state. The retired Sports Law URL 301s to /insights. |
| Practice-area experience and ranking | `supabase/migrations/20261206000006_specialty_experience.sql` · `components/directory/forms/LawyerForm.tsx` · `lib/directory/api.ts` — Up to three areas, each with years and an overview; search ranks by years in the matched area. Older rows have no years and rank below stated ones. |
| Premium contact gate | `lib/directory/publishing.ts` · `app/directory/actions/inquiries.ts` · `app/directory/actions/service-requests.ts` · `app/directory/lawyer/[id]/page.tsx` — Basic profiles are discoverable but cannot be messaged; the forms are withheld and both server actions refuse. Legacy paid tiers keep their entitlement. |
| First-visit directory tour | `components/directory/DirectoryTour.tsx` · `components/directory/tour/ProductTour.tsx` · `components/directory/tour/useTour.ts` · `app/directory/page.tsx` · `components/directory/Footer.tsx` — Spotlight walkthrough over the home page: search, audience tabs, the three listing paths and the add-listing CTA. Shows once per browser; the footer link replays it via /?tour=1. Steps whose target is missing, hidden or taller than 72% of the viewport are skipped, so mobile runs three steps. |
| Help centre with real article URLs | `app/directory/help/page.tsx` · `app/directory/help/[slug]/page.tsx` · `components/directory/HelpSidebar.tsx` · `lib/help.ts` · `next.config.js` — The 25 guides moved out of the client-side query-param viewer into server-rendered pages: /help is a real index and each article has its own address, title and description. Old ?article=<slug> links redirect. The empty 'Knowledge Base' index was deleted and /knowledge 301s to /insights; only the /knowledge/[slug] reader (firm articles and podcasts) remains. |
| Schema.org structured data | `lib/structured-data.ts` · `components/directory/JsonLd.tsx` · `app/directory/layout.tsx` · `app/directory/lawyer/[id]/page.tsx` · `app/directory/chamber/[id]/page.tsx` · `app/directory/help/[slug]/page.tsx` — Organization and WebSite with a SearchAction on the directory layout; Attorney plus BreadcrumbList and a FAQPage on lawyer profiles; LegalService for published firms; Article on help guides; ItemList on search results and the help index. Contact details appear only when the page shows them, so a Basic listing's email and phone never reach the markup, and ratings are deliberately unmarked. |
| Help search and demand signal | `components/directory/HelpSearch.tsx` · `components/directory/HelpFeedback.tsx` · `app/api/help-signal/route.ts` · `app/directory/help/page.tsx` — Client-side search over the 25 guides (no model, no network), plus a yes/no 'Did this answer it?' on each article. Settled queries and votes post once to /api/help-signal, which logs a structured line (no IP, no user id) — the stopgap until an events table exists, and the backlog that decides whether a model is worth adding. |
| Opt-in retired assistant (easter egg) | `components/directory/Assistant1997.tsx` · `lib/assistant-lines.ts` · `lib/assistant-lines.test.ts` · `app/directory/layout.tsx` — Hidden at ?clippy=1 and killed permanently by ?clippy=0. No model, no key, no network: the line is chosen from the pathname plus two greps of the rendered page (no-result searches, profiles with no reviews, 404s). Never renders in the dashboard, checkout, inquiry or auth routes. Returning after dismissal every third visit, silently. |
| Front-page ad placements | `lib/ads.ts` · `components/ads/ad-slot.tsx` · `components/Header.tsx` · `app/(main)/page.tsx` · `app/(main)/insights/[slug]/page.tsx` · `supabase/migrations/20261207000003_ad_slot_placements.sql` · `public/ads` — Header banner, three slots above the law shelf, a strip between sections and one under the comments, each sold separately. Constraint applied and house creatives booked. The shelf is server-rendered CSS chips — react-fast-marquee rendered nothing under React 19. Still unbuilt: category targeting and self-serve advertiser payment. |
| Editable site text | `lib/site-text.ts` · `app/admin/site-text/page.tsx` · `app/admin/site-text/actions.ts` · `supabase/migrations/20261208000001_site_text.sql` · `components/Footer.tsx` · `app/directory/about/page.tsx` — Five public lines — directory hero subtitle, About intro, footer paragraph, newsletter heading and subheading — read from a `site_text` table and edit at /admin/site-text. Defaults live in code, so a missing or failed row renders the shipped sentence, never a blank. A key is wired by hand: adding one does nothing until a page reads it, and the screen says so. |
| Self-serve advertising | `app/(main)/advertise/page.tsx` · `app/(main)/advertise/actions.ts` · `app/(main)/advertise/callback/page.tsx` · `app/(main)/advertise/report/[reference]/page.tsx` · `lib/ads.ts` · `app/admin/ads/page.tsx` · `supabase/migrations/20261210000001_ad_booking.sql` — An advertiser picks a placement, uploads a creative at that slot's exact size, pays and lands in a review queue; approving starts a 30-day flight. Sizes are code; prices and the on/off switch are data, so nothing is sold until Tobi sets a number. A wrong shape is refused before payment. Bookings can target a section. The receipt carries a report link by payment reference. |

## 2. Partial 🟡

| Feature | Gap |
|---|---|
| Gallery plan caps | Caps defined (free 3 / premium 6 / firm 12) but the firm cap is never passed server-side, and the chamber form writes from the browser client with no validation. See D2. |
| Pricing currency (NGN) | Formatter is correct, but plans are seeded with dollar-era values and the table has no currency column — pages render ₦20 / ₦2. Blocked on Q2–Q6. See D1. |
| Silver tier | Visible in the ladder and upgrade card, but the plan rows are ₦0 with empty features (PLACEHOLDER). Needs C21 contents. See D3. |
| Bookmarks — 'Saved Lawyers' | Kept and renamed, but the button renders only on the profile page; cards accept `bookmarked` and ignore it. See D5. |
| Calendly removal | UI is gone (column kept by decision), but dead state/type fields remain. See D6. |
| Verified badge at profile level + Claim Badge flow | Card-level done; profile-level badge and claim flow unconfirmed. |
| Error boundaries on all routes | No app/admin/error.tsx and no dashboard-level boundary. See D9. |

## 3. Scaffolded but empty 🟦

Route directories exist but contain **no `page.tsx`**. Confirmed 2026-12-06 that no nav link points at them.

| Feature | Path | Note |
|---|---|---|
| Legislations archive | `app/directory/legislations/page.tsx` | ComingSoon stub only. |

## 4. Not started 🔴

| Feature | Tier | Notes |
|---|---|---|
| Live chat dashboard | — | Directory exists with no page.tsx; no nav link points at it. |
| Wallet | — | Empty dir; no nav link. |
| Packages | — | Empty dir; no nav link. |
| Live chat | 4 | Pricing page advertises live chat; no code. |
| Admin product analytics — signups, subscribers, revenue, funnel | 5 | No app/admin/analytics; stats live as a block on the dashboard. |
| Admin enhancements — CSV export, growth charts, multi-admin, audit log, WYSIWYG | 6 | No work started. |
| Infrastructure hardening | 7 | No work started. |
| Unit + E2E tests, CI/CD, monitoring, backup strategy | — | README 'Testing & Infra' section only. |

## 5. 12 Sep call — what's still open

Agreed with Tobi on 2026-09-12. Full context: `HANDOFF.md` §6. Item-by-item walkthrough: [`docs/TOBI-12SEP-CHANGES.md`](TOBI-12SEP-CHANGES.md).

**Built and verified:** 14 of 23 changeset items fully shipped · 4 partial — tier ladder, featured ranking, post caps + paid extras, insights surfacing, premium intro video, Lens courses, chamber parity, private pricing, service requests + paid bookings, no Calendly (UI), chamber admin + PR publishing, dashboard cleanup, NGN formatting, law-firm labels.

| # | Item | Status | What's blocking it |
|---|---|---|---|
| C01 | Chambers subscribe — separate pricing | 💬 | Per member lawyer (seat-based) — uncertain, confirm with Tobi (→ Q1). |
| C04 | Enterprise price ₦3–5M/annum | 💬 | Same as chamber — enterprise = chamber/law firm, one price. Exact annual figure still needs Tobi (→ Q9). |
| C10 | Profile picture only (restrict uploads) | 🟡 | Keep the gallery; enforce plan caps — free 3 / premium 6 — plus a higher cap for law firms. No blanket 'profile picture only'. Add image validation. Overrides Tobi's instinct: photos convert. |
| C13 | Remove 'link to directory' attribution | 🔴 | Q10 — Take out the 'link to directory' — remove the Link Directory feature, or a badge/attribution? |
| C16 | No Calendly / external calendar | 🟡 | Hide UI only — remove the LawyerForm field + the profile display; keep the calendly_url column in the DB (no destructive migration). |
| C18 | Dashboard cleanup (bookmarks, history) | 🟡 | Keep Bookmarks for both roles — a lawyer saving a peer is valid (referrals, co-counsel, benchmarking). Fix the confusion with clarity, not deletion: rename to 'Saved Lawyers'. Also clean up the subscription/history section. |
| C19 | Move to AWS | ⏸ | Keep building with Supabase. If Shefiu insists on DigitalOcean, self-host Supabase on DO (code unchanged). No full migration off Supabase — 66 files are coupled to the SDK: auth, createClient, RLS, Storage. |
| C20 | Currency — Naira for Nigeria | 🟡 | Q2 — Premium Single (Lawyer, 365d) — NGN price?<br>Q3 — Premium Package (Lawyer, 365d) — NGN price?<br>Q4 — Premium Single (Client, 90d) — NGN price?<br>Q5 — Premium Package (Client, 90d) — NGN price?<br>Q6 — Premium (Chamber / Law Firm, 365d) — NGN price? |
| C21 | Silver category (which items stay/add) | 💬 | Q8 — Silver category — which items stay vs get added? |

## 6. Known defects (11 open)

Found by the 2026-12-10 code verification. Security findings are **not** duplicated here — see [`docs/AUDIT-2026-10-20.md`](AUDIT-2026-10-20.md).

| # | Defect | Severity | Impact | Evidence |
|---|---|---|---|---|
| D1 | Plans still seeded in USD but formatted as NGN | high | Every plan renders the dollar-era figure as naira — Premium Single shows ₦2 for 365 days, Package ₦20 — and Paystack would charge exactly that. Blocked on Q2–Q6. | `supabase/migrations/20260629000002_update_plans_data_exact.sql` · `supabase/migrations/20260628000001_create_plans_table.sql` · `lib/currency.ts` |
| D2 | Firm/law-firm gallery cap not enforced server-side; chamber gallery unvalidated | high | Free users can exceed gallery caps via the chamber form. | `app/directory/actions/submit-listing.ts` · `app/directory/dashboard/chamber/chamber-form.tsx` · `lib/directory/publishing.ts` |
| D3 | Silver plan rows are ₦0 with no features | high | The pricing page advertises an empty middle tier. | `supabase/migrations/20261016000002_post_caps_and_credits.sql` |
| D4 | Corporate-posts Basic tier shipped on the ₦100 test price | medium | Every Corporate Posts surface advertised ₦100, and Paystack would have charged ₦100 for the Basic tier. | `lib/corporate-posts.json` · `app/directory/corporate-posts/page.tsx` · `app/directory/corporate-posts/submit/page.tsx` |
| D5 | Bookmark affordance absent from cards | low | 'Saved Lawyers' is only usable from a profile page. | `components/directory/LawyerCard.tsx` · `app/directory/lawyer/[id]/page.tsx` |
| D6 | Dead Calendly state/type fields after UI removal | low | Dead code; misleads future readers into thinking Calendly is supported. | `components/directory/forms/LawyerForm.tsx` · `app/directory/lawyer/[id]/page.tsx` |
| D7 | Three empty dashboard dirs (chat, wallet, packages) | low | Harmless, but suggests shipped features; no nav links point at them. | `app/directory/dashboard` |
| D8 | No admin analytics route | medium | Tier 5 telemetry (signups, subscribers, revenue, funnel) is blocked. | `app/admin/page.tsx` |
| D9 | Error boundaries on only two routes | low | Admin and dashboard failures fall through to the root boundary. | `app/error.tsx` · `app/directory/error.tsx` |
| D10 | Category filtering used `.eq()` on a TEXT[] column — every category page 400'd and rendered empty | high | `/insights?category=*` and `/category/*` returned 404/empty because PostgREST rejected `category=eq.news` with "malformed array literal". Corporate Posts were invisible for the same reason. | `lib/api/articles.ts` |
| D11 | Corporate Posts listing fetched the 50 newest articles then filtered in JS | medium | Any burst of ordinary published articles pushed Corporate Posts off the listing entirely. | `app/directory/corporate-posts/page.tsx` · `lib/api/articles.ts` |
| D12 | Email verification links land signed-out (PKCE code / implicit hash) | high | Confirmation links went to GoTrue /auth/v1/verify, which redirects with ?code= (needs the code-verifier cookie, so it fails on a phone) or #access_token (a fragment no route can read). Users were verified but signed out. | `lib/auth/confirm.ts` · `app/auth/confirm/route.ts` · `app/directory/auth/confirm/route.ts` · `app/api/auth/hook/route.ts` |
| D13 | Corporate Post detail page escaped its content instead of rendering it | medium | Every Corporate Post showed its raw HTML — tags and all — because the body was passed to React as text. Paying customers got a visibly broken page, and the WordPress copy was the only readable version. | `app/directory/corporate-posts/[slug]/page.tsx` · `app/directory/knowledge/[slug]/page.tsx` |
| D14 | `.prose` was a no-op — article bodies had no typography | medium | The typography plugin was never installed, so every `.prose` class did nothing: paragraphs flush together, headings at body size, no list markers, no link colour — on terms, privacy, knowledge and every article body. | `app/globals.css` · `package.json` |
| D15 | No lawyer could save a listing: lawyers table had no INSERT policy | high | Every listing save was rejected by row-level security while the form reported success, so no lawyer ever reached the directory. | `supabase/migrations/20261126000001_directory_owner_policies.sql` · `app/directory/actions/submit-listing.ts` |
| D16 | Listing form showed success when the save was rejected | high | A failed write rendered the 'Listing Submitted — pending verification' panel, so the person believed they were listed. | `components/directory/forms/LawyerForm.tsx` · `app/directory/actions/submit-listing.ts` |
| D17 | Unverified lawyer listings were publicly readable with contact details | high | The anon API returned pending lawyers including phone and email, so unverified and spam profiles could be enumerated. | `supabase/migrations/20261126000001_directory_owner_policies.sql` |
| D18 | Draft firms were publicly readable | medium | A firm without a description or contact was visible through the API before it was published. | `supabase/migrations/20261126000001_directory_owner_policies.sql` |
| D19 | Public firm registration created a firm with no owner | high | The chamber row had no user_id and no chamber_admins row, so the firm could never be found or edited from a dashboard. | `app/directory/actions/register-chamber.ts` · `components/directory/forms/ChamberForm.tsx` |
| D20 | Deleting a profile erased the lawyer verification record | high | profiles cascaded from auth.users and verifications cascaded from profiles, so deleting an account silently destroyed its moderation history. | `supabase/migrations/20261126000003_listing_continuity.sql` |
| D21 | Anonymous readers can read every profile row | medium | profiles has two public SELECT policies using true; phone, address and contact_form_recipient are exposed for every user. | `supabase/migrations/20260615000001_add_admin_rls_policies.sql` · `lib/api/articles.ts` |
| D22 | No database backups or point-in-time recovery | high | The organisation is on the free plan: backups is empty and pitr_enabled is false, so a bad delete is unrecoverable. | `scripts/snapshot-data.mjs` · `supabase/migrations/20261126000004_backup_bucket.sql` |
| D23 | Lawyer dashboard says 'under review' before anything was submitted | low | A new lawyer with no verification row is told their listing is under review, which hides the next step. | `app/directory/dashboard/page.tsx` |
| D24 | Bloomfield firm is published without meeting the publish gate | medium | The only live firm has no description and no contact, yet published_at is set, so /chamber shows an incomplete listing. | `lib/directory/publishability.ts` · `docs/data/decisions.json` |
| D25 | Service requests charge a booking fee, which is client intermediation | high | The booking flow takes money from a client to connect them to a lawyer. Tobi ruled the platform discovery-only; Nigerian ethics forbid an intermediary between lawyer and client. | `app/directory/actions/service-requests.ts` · `app/directory/lawyer/[id]/ServiceRequestForm.tsx` |
| D26 | Plans table cannot express the agreed $50/$100 yearly tiers | high | Plans are seeded from the dollar-era list and rendered as naira without conversion (D1). There is no Basic/Premium pair, no yearly term and no naira equivalent shown. | `supabase/migrations/20261206000007_lawyer_tiers.sql` · `app/directory/actions/plans.ts` · `app/directory/pricing/page.tsx` |
| D27 | Practice areas carry no years of experience or work overview | medium | Ranking by years in the practice area searched is impossible: lawyer_specialties stores only a specialty id, and the form captures no per-area years or overview. | `supabase/migrations/20261206000006_specialty_experience.sql` · `components/directory/forms/LawyerForm.tsx` · `lib/directory/api.ts` |
| D28 | About 410 published article slugs were mangled by a past import | high | Their public URLs will not match the WordPress originals at cutover, so those 410 permalinks would 404 or redirect to the wrong article — the exact SEO loss the cutover exists to prevent. | `docs/plans/wordpress-cutover.jsonl` · `docs/data/timeline.json` |
| D29 | Seven WordPress posts have no matching article row | medium | Publishing those posts to the new site would quietly drop seven pieces of the archive, and their URLs would 404 after cutover. | `docs/plans/wordpress-cutover.jsonl` · `docs/data/timeline.json` |
| D30 | Slack approval publishes to WordPress before the database | high | Approving an article sends it to WordPress first and only then marks the row published, so WordPress stays in the write path and cutover breaks approval. | `app/api/slack/interactions/route.ts` · `app/api/ingest/articles/route.ts` · `lib/articles/ingest.ts` · `supabase/migrations/20261206000005_article_ingest.sql` |
| D31 | Pricing CTA sent directory visitors to a 404 | medium | On the directory host, 'Contact sales' and the help/search contact links pointed at /contact, which the middleware rewrites to /directory/contact — a route that did not exist. | `app/directory/contact/page.tsx` · `app/(main)/contact/page.tsx` |
| D32 | The firm plan charged per seat: ₦15,000,000 for a ₦1,000,000 plan | high | The pricing card showed one annual fee of ₦1,000,000 for the firm, but checkout sent the included seat count (15) and the server multiplied the plan price by it. A firm clicking 'Subscribe the firm' would have been charged ₦15,000,000. | `app/directory/actions/payments.ts` · `app/directory/api/webhooks/paystack/route.ts` · `app/api/webhooks/paystack/route.ts` · `lib/directory/seats.ts` |
| D33 | The Clients tab on pricing was empty | medium | The page drew only tiers that had hand-written copy in the file, so the client role - which had database rows but no copy - rendered no cards at all. A visitor switching to Clients saw a blank panel. | `app/directory/pricing/page.tsx` · `app/directory/actions/plans.ts` · `supabase/migrations/20261206000008_client_plans.sql` |
| D34 | A paid firm could be written as free because the update failed silently | high | The chambers tier check only allowed free, premium_package and enterprise, so 'premium' was rejected. The update ignored the error: the webhook answered 200, the transaction read completed, and the firm stayed on free with one seat. | `supabase/migrations/20261207000002_chamber_tier_values.sql` · `lib/directory/entitlement-grant.ts` |
| D35 | Invoices asked for payment into a placeholder account | high | Every invoice email and PDF printed 'Lawyard Publishing Ltd, GTBank 0123456789' — a placeholder that reads as a real account. A client following it would send money nowhere, and the entity name was never confirmed. | `lib/billing/bank-details.ts` · `lib/api/email-layout.ts` · `lib/api/invoice-pdf.tsx` |
| D36 | Any account could promote itself to admin | high | `profiles` let its owner UPDATE the row with no column restriction, and `getAdminClient()` trusted `profiles.role`. A new client account set its own role to 'admin' in one request and the row returned it; a paid tier went the same way. | `lib/supabase/admin-auth.ts` · `lib/auth/roles.ts` · `supabase/migrations/20261211000001_profiles_role_is_not_self_assignable.sql` · `scripts/invite-writer.mjs` |
| D37 | Production was paused for a month by crawler CPU, not by readers | high | Fair-use CPU hold 2026-12-11 to 2027-01-10: every deployment answers 402 DEPLOYMENT_DISABLED on all four hosts, so the directory is offline. www is unaffected (WordPress). 122k Alibaba and 26k China Unicom requests a day, each a render. | `lib/edge-guard.ts` · `lib/edge-guard.test.ts` · `lib/supabase/public.ts` · `middleware.ts` · `app/robots.ts` · `app/robots-news.txt/route.ts` |

**Fix notes**

- **D1** — Checkout guard added: a non-zero price below ₦1,000 is treated as a placeholder, so the plan renders "Pricing under review" + "Enquire" and cannot be bought. Real NGN figures in plans.price flip it back on with no deploy.
- **D2** — Firm gallery cap now applied server-side (chamber role or chamber_id); the chamber form writes through a server action that clamps the gallery, gates the intro video and checks chamber_admin membership.
- **D3** — Fill features + price once Tobi answers Q8 (C21 contents).
- **D4** — Set Basic to ₦100,000 in lib/corporate-posts.json (price + formatted_price) and dropped the "TEST PRICE" description. Deployed and verified in the live HTML.
- **D5** — LawyerCard renders BookmarkButton when signed in, on both grid and list variants; the list variant stops click propagation so bookmarking does not navigate.
- **D6** — Removed the leftover calendly_url field from LawyerForm state and the public profile type.
- **D7** — Deleted the empty dashboard directories (chat, wallet, packages) so no nav-less shells imply shipped features.
- **D8** — Build app/admin/analytics on top of getAdminStats + revenue queries.
- **D9** — Added route-level error boundaries at app/admin/error.tsx and app/directory/dashboard/error.tsx, so admin and dashboard failures no longer fall through to the root boundary.
- **D10** — Added `categoryCandidates()` and switched filtering to `.overlaps()`. `lib/api/articles.ts` still owns the helper; the news front end that surfaced the bug, and the empty directory category page, were both retired.
- **D11** — Filter server-side with `article_type = corporate_post` via the new `articleType` option on `getPublishedArticles()`.
- **D12** — Added lib/auth/confirm.ts using verifyOtp({type, token_hash}) — no cookie needed — served at /auth/confirm on both hosts; the hook now mails that link and keeps ?next=. Verified live: session cookie set, redirect to /search.
- **D13** — Render through `dangerouslySetInnerHTML` like the insights page and rebuild the template to match it; `lib/sanitize.ts` cleans the HTML on save and again on read; excerpt fallbacks are plain text. Same fix on `/directory/knowledge/[slug]`.
- **D14** — Added `@tailwindcss/typography` with Lawyard's register via the plugin's variables (bronze links, serif headings), then fixed what it exposed: `prose-invert` used unconditionally on two light pages, and near-white `text-accent` headings.
- **D15** — Owner INSERT/UPDATE policies added; public read restricted to verified rows, owners and admins.
- **D16** — The mutation throws on a returned error; the action logs the Postgres detail and returns a readable message.
- **D17** — Public select policy now requires verification_status = 'verified', or the row owner, or an admin.
- **D18** — Public select requires published_at, or firm ownership/admin; admin and owner management unchanged.
- **D19** — A server action creates the firm, its owner and the owner's admin row together, then sends the owner to complete it.
- **D20** — Verification and listing foreign keys are ON DELETE RESTRICT; deletions are now deliberate and audited.
- **D21** — Move public reads to a column-limited view (id, name, avatar, bio, links), or revoke anon column grants; article author joins use the view.
- **D22** — Nightly logical snapshot to the private backups bucket is scheduled; PITR needs a paid plan and remains the real fix.
- **D23** — Branch the banner on verification_status: none → 'not submitted', pending → 'under review', rejected → 'changes needed'.
- **D24** — Run the publishability check over existing firms and unpublish (or complete) any that fail it.
- **D25** — Service requests are created as `requested` with no fee and no checkout; the form states that fees are agreed with the lawyer. Legacy pending_payment rows still verify.
- **D26** — Basic ($50) and Premium ($100) yearly rows with `price_usd` and `tier_key`; the naira charge stays 0 until Tobi sets it, so the page shows the dollar figure and disables checkout.
- **D27** — `lawyer_specialties` stores years and an overview; the listing form captures up to three areas; search ranks by years in the matched area and the profile shows both.
- **D28** — Re-derive each slug from its WordPress permalink (post_name), verify against wp-json/wp/v2/posts, and add the old/new pair to the 301 map before DNS moves.
- **D29** — Import the seven by id from the WordPress API, or record each as deliberately dropped with a reason, before the cutover gate.
- **D30** — Publish in the app first and mirror to WordPress only when PUBLISH_TO_WORDPRESS is set; approval stores a future post as 'scheduled' and the hourly function publishes it when due.
- **D31** — Added a directory contact page that reuses the existing form and inbox, so the link resolves on the directory host and the news host.
- **D32** — Amount is the plan price; the seat count only sets the entitlement (15 profiles, PD-005). Verification and both webhooks now agree on the firm tier and the seat grant.
- **D33** — Plans come from the database; hand-written copy is merged in where it exists. Client plans are now Free and Premium, with the premium amount flagged pending because Tobi has not set it.
- **D34** — The constraint now lists the tiers the product has, and every grant checks the write and throws, so a rejected update cannot look like success.
- **D35** — The block renders only when INVOICE_BANK_NAME and INVOICE_ACCOUNT_NUMBER are set, and the legal entity comes from INVOICE_COMPANY_NAME. Unset means no transfer instruction, never a fabricated one.
- **D36** — Privilege reads auth `app_metadata.role`, which only the service role writes; `profiles.role` no longer gates anything. A trigger migration refusing role and subscription writes outside the service role still needs applying.
- **D37** — Public reads are cached (CH-124); `lib/edge-guard.ts` refuses scraper agents and noisy networks in middleware with a cached 403, and robots.txt asks first. The hold itself remains: wait for the lift, upgrade to Pro, or leave Hobby.

## 7. Must-do before public launch

| Item | Status |
|---|---|
| Rate limiting (Upstash Redis) on forms | 🔴 |
| pg_cron: auto-archive pending_payment > 24h | 🔴 |
| PDF download infrastructure | 🔴 |
| Error boundaries on all routes | 🟡 |
| 301 redirects from old WordPress URLs | 🔴 |
| Email notification system | 🔴 |
| Subscription expiry cron | ✅ |
| Paystack webhook fix (service role, chamber subs, featured) | ✅ |
| Plans priced in NGN | 🔴 |

## 8. Open questions (blocking)

- **Q2** — Premium Single (Lawyer, 365d) — NGN price? *(from C20)*
- **Q3** — Premium Package (Lawyer, 365d) — NGN price? *(from C20)*
- **Q4** — Premium Single (Client, 90d) — NGN price? *(from C20)*
- **Q5** — Premium Package (Client, 90d) — NGN price? *(from C20)*
- **Q7** — Scrap the 60-min corporate-post clash detection? (blocks back-to-back posts from different brands) *(from )*
- **Q8** — Silver category — which items stay vs get added? *(from C21)*
- **Q9** — Exact annual figure for enterprise / law firm (range heard as ₦3–5M — confirm) *(from C04)*
- **Q10** — Take out the 'link to directory' — remove the Link Directory feature, or a badge/attribution? *(from C13)*
- **Q11** — Booking fee amount (client → Lawyard, before the slot is confirmed) *(from C15)*

> Accumulating list: [`docs/TOBI-12SEP-CHANGES.md`](TOBI-12SEP-CHANGES.md) § *Questions for Tobi*.

---

## Maintenance

- **Never edit this file.** Add or change a row in `docs/data/*.json`, then run `pnpm run docs:render`.
- **Never trust the docs alone:** re-verify 🟡/🟦 rows against code before flipping a status, and set `verified` in `features.json`.
- `pnpm run docs:check` fails if this file and the JSON disagree, if an id is duplicated, if a cross-reference dangles, or if an evidence path no longer exists.
- Superseded by this system: the `README.md` §Status table and `docs/features.md`.
