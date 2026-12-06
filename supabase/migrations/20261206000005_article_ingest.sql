-- Native article ingest.
--
-- Editorial publishing currently calls WordPress first and only then marks the
-- article published here, so the old site stays in the write path and a cutover
-- would break approval. This gives the app its own write path: an external
-- automation posts here, the app owns the row, and WordPress becomes optional.
--
-- Two pieces:
--
--   1. `articles.ingest_key` — one stable idempotency key per source item. A
--      re-run updates the same row instead of duplicating the archive. The
--      partial unique index keeps legacy rows (NULL) unaffected.
--   2. `article_ingest_tokens` — scoped tokens, stored as SHA-256 hashes. A
--      token that can create articles must not be able to read profiles or
--      payments, and revocation has to be a single update. Only the service
--      role touches this table; there are deliberately no RLS policies.

ALTER TABLE public.articles
  ADD COLUMN IF NOT EXISTS ingest_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS articles_ingest_key_uniq
  ON public.articles (ingest_key)
  WHERE ingest_key IS NOT NULL;

-- The scheduler publishes rows whose time has come; keep that scan cheap.
CREATE INDEX IF NOT EXISTS articles_scheduled_due_idx
  ON public.articles (scheduled_date)
  WHERE status = 'scheduled';

-- A future post needs a status of its own: `published` would make it visible
-- immediately and `draft` would never come out. Replace the old four-value
-- check rather than widening it in place.
ALTER TABLE public.articles DROP CONSTRAINT IF EXISTS articles_status_check;
ALTER TABLE public.articles ADD CONSTRAINT articles_status_check
  CHECK (status IN ('draft', 'pending_review', 'published', 'archived', 'scheduled'));

CREATE TABLE IF NOT EXISTS public.article_ingest_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  scopes TEXT[] NOT NULL DEFAULT ARRAY['articles:write']::TEXT[],
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.article_ingest_tokens ENABLE ROW LEVEL SECURITY;

-- Service role only. No policy is the point: anon and authenticated must never
-- read a hash or mint a token.
REVOKE ALL ON public.article_ingest_tokens FROM anon, authenticated;

COMMENT ON COLUMN public.articles.ingest_key IS
  'Stable idempotency key for external publishing (source id, URL or slug). NULL for rows created in-app.';
