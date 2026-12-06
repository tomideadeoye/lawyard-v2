# Build review — 5 December 2026

Review of the Next.js build with Tobi. Decisions are recorded as PD-016 to PD-024
in `docs/data/decisions.json`; this page is the working order that follows from
them.

## What was approved

- Moving the main site off WordPress onto this build.
- The directory as the single user database: one account for a lawyer, a firm,
  a corporate legal team or a client.
- A cleaner, less "AI-built" look with fewer categories.

## Workstreams

### 1. Migration and data plumbing (blocking everything else)

The new site currently reads the old WordPress content through the public site.
That is not a migration, it is a mirror. Before cutover we need:

- **Sheffield:** how the AI workflow and the scrapers publish, so they write to
  this application instead of WordPress.
- **Damola:** the legacy WordPress database, the book database, and how staff
  writers publish directly.
- **Us:** an import path for both posting routes (direct backend, Slack approval)
  and a redirect map for indexed URLs.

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
| 2 | Regulatory Updates category, leading the homepage; brief the Slack publisher | Us | — | not started |
| 3 | Remove Sports Law, redirect the retired category | Us | — | not started |
| 4 | Global copy sweep — "Your trusted legal directory", no geography | Us | — | not started |
| 5 | Ad slots built, dimensions documented, list sent to Tobi | Us | — | not started |
| 6 | Advertiser self-serve submission and payment | Us | 5, Tobi's prices | blocked on pricing |
| 7 | Connect scrapers and Slack workflow to this app | Us + Sheffield | Sheffield's access | blocked on access |
| 8 | Import legacy content, books and staff-writer posts; redirect map | Us + Damola | Damola's export | blocked on access |
| 9 | Firm recruitment mode | Us | — | not started |
| 10 | Corporate request-for-proposal workflow | Us | — | not started |
| 11 | Jobs board scraper | Us | Daniel's source list | blocked on sources |
| 12 | Admin editor for site copy | Us | — | not started |
| 13 | Podcast/TV split and working previews | Us | — | not started |
| 14 | Seed five supporting firms, then send login details | Us | Tomide's approval | not started |
| 15 | Prices: ad slots, four directory plans, Silver tier | Tobi | 5 | waiting |

## Open questions

1. **Prices.** Ad slot prices once the slot list is sent; the four outstanding
   directory plan prices; the Silver tier.
2. **Access.** Sheffield's workflow documentation and Damola's database export.
3. **Job sources.** Daniel's top-ten list per jurisdiction.
4. **RFP revenue.** The user fee is agreed in principle; the amount is not set.

## Suggested order

1. Finish directory testing — a lawyer must be able to save, be verified and
   appear in search; a firm must publish and appear in the chamber list.
2. Regulatory Updates category, Sports Law removal, global copy sweep. These are
   small and change what every visitor sees.
3. Ad slot list to Tobi, then the advertiser flow once prices come back.
4. Migration plumbing with Sheffield and Damola, then cutover.
5. Recruitment mode, RFP workflow, jobs board, copy editor.
6. Seed the five firms once their pages can be completed without our help.
