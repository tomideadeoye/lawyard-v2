# A portable build of the whole app.
#
# The point of this file is that the site does not belong to Vercel. `next build`
# emits a self-contained server (`.next/standalone`), and the three stages below
# turn that into an image any Node host can run — Fly, Render, a VPS. Hosting is
# then a deployment detail, not an architectural commitment: the fair-use hold of
# December 2026 took every deployment offline for thirty days, and no host should
# be able to do that again by itself.
#
#   docker build -t lawyard-v2 .
#   docker run -p 3000:3000 --env-file .env.production lawyard-v2

FROM node:22-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN corepack enable

# ── dependencies ────────────────────────────────────────────────────────────────
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# ── build ───────────────────────────────────────────────────────────────────────
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The build reads the public Supabase variables: the reader prerenders the newest
# fifty articles and the navigation categories, and falls back to on-demand
# rendering when it cannot reach the database. Private keys are not needed here.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_NEWS_URL
ARG NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_NEWS_URL=$NEXT_PUBLIC_NEWS_URL \
    NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=$NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
RUN pnpm run build

# ── runtime ─────────────────────────────────────────────────────────────────────
FROM base AS run
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# `sharp` ships its own libvips; the slim base carries no build tools, which is
# the point — nothing here compiles at runtime.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

# The revalidation cache lives here. On a host with a volume, mount it at
# /app/.next/cache so a restart does not throw away eleven thousand warm pages.
RUN mkdir -p /app/.next/cache

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
