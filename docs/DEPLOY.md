# Deploying this app somewhere that is not Vercel

The point of this file is that hosting is a deployment detail, not an
architectural commitment. In December 2026 a Hobby fair-use CPU hold took every
deployment of this project offline for thirty days — `softBlock.reason =
FAIR_USE_LIMITS_EXCEEDED`, `blockedDueToOverageType = fluidCpuDuration` — and no
host should be able to do that by itself again.

`output: "standalone"` in `next.config.js` means `next build` produces a
self-contained Node server. `Dockerfile` turns it into an image. From there the
app runs anywhere Node runs.

## What the app needs from a host

| Need | Why |
|---|---|
| A Node process, not only a static host | `sharp` (media ingest), `@react-pdf/renderer` (invoices), Supabase auth cookies, server actions |
| A writable `.next/cache` | revalidated pages. Without it every restart sends eleven thousand URLs back through a cold render |
| One always-on instance | the directory is the business; a host that sleeps takes a minute to answer the first morning visitor |
| A CDN in front | crawlers must be absorbed before they reach the process — this is the layer that failed |

## The three destinations, priced

| Host | Monthly | Change needed | Trade |
|---|---|---|---|
| Vercel Hobby | $0 | none | what just cost thirty days. Not a destination, a trial |
| Vercel Pro | $20 per seat | none | cheapest *code* risk, most expensive money |
| **Fly.io, London** | **~$5.70** (shared-cpu-1x 1GB) + $0.15 volume | `fly.toml` is written | one machine, no edge network — Cloudflare covers that |
| Render free | $0 | `render.yaml` is written | spins down after 15 min idle, ~1 min cold start |
| Hetzner CX22 | €3.79 | Caddy/TLS/backups are yours | cheapest always-on, most ops |
| Oracle Always Free ARM | $0 | full setup | free forever, but idle instances can be reclaimed |
| Cloudflare Workers | $5 | **no** — needs an edge rewrite | `sharp` and `@react-pdf` are Node-only; this is a project, not a migration |

## The move (Fly, when a card carries $6)

```bash
docker build -t lawyard-v2 .
fly launch --no-deploy --copy-config          # fly.toml is already in the repo
fly volumes create nextcache --size 1 --region lhr
fly secrets import < .env.production
fly deploy
curl -s https://lawyard-v2.fly.dev/api/health # {"ok":true,...}
```

Then, in Cloudflare (the zone is already there — `oswald/nicole.ns.cloudflare.com`):

1. `directory.lawyard.org` → CNAME to the Fly hostname, **proxied** (orange cloud).
2. A rate-limiting rule: more than 60 requests per minute per IP to `/*` → block 10 minutes.
3. Bot Fight Mode on.
4. Cache rule: cache `/insights/*`, `/category/*`, `/tv/*`, `/podcasts/*` for an hour at the edge; bypass for `/api/*` and `/directory/*`.

Step 2 and 3 are the whole point of putting Cloudflare in front: the origin never
sees the traffic that ended the last host.

## Environment

Public (needed at build time, safe in the image):

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
NEXT_PUBLIC_SITE_URL          https://directory.lawyard.org
NEXT_PUBLIC_NEWS_URL          https://www.lawyard.org
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY
NEXT_PUBLIC_TURNSTILE_SITE_KEY
```

Private (runtime only, never in a build arg):

```
SUPABASE_SERVICE_ROLE_KEY  SUPABASE_TURNSTILE_SECRET_KEY  AUTH_SEND_EMAIL_HOOK_SECRET
PAYSTACK_SECRET_KEY        FLUTTERWAVE_SECRET_KEY         FLUTTERWAVE_WEBHOOK_HASH
BREVO_API_KEY              BREVO_PROD_LIST_ID            BREVO_TEST_LIST_ID     RESEND_API_KEY
R2_ACCOUNT_ID  R2_ACCESS_KEY_ID  R2_SECRET_ACCESS_KEY  R2_BUCKET  R2_ENDPOINT
SLACK_WEBHOOK_*  DIRECTORY_SLACK_WEBHOOK  DIRECTORY_SLACK_SIGNING_SECRET
CRON_SECRET  PM_BOARD_TOKEN  PRODUCT_OWNER_TOKEN  WP_API_URL  WP_USERNAME  WP_APP_PASSWORD
EDGE_BLOCKED_COUNTRIES (optional — defaults to CN)
```

## Verify the move, in this order

```bash
node scripts/check-hosts.mjs                                   # 200 from the new host
curl -sI https://directory.lawyard.org/insights/<slug> | grep -i x-nextjs-cache
curl -s -o /dev/null -w "%{http_code}\n" -A "Mozilla/5.0 (compatible; Bytespider)" https://directory.lawyard.org/
```

- second request to an article → `x-nextjs-cache: HIT`, `s-maxage=300`
- Bytespider → `403` with `x-guard: ua:bytespider`
- Googlebot → `200`

## What is deliberately not here

- **Cloudflare Workers.** The `sharp` and `@react-pdf` routes would have to become
  R2/WASM work. Real effort, no payoff yet.
- **A static export.** The app has auth, inquiries, payments and preview drafts.
- **Moving the news site.** `www.lawyard.org` is WordPress right now and is not
  the app's problem.
