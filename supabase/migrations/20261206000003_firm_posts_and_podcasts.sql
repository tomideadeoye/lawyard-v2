-- Firm posts: podcasts can be published as a firm, and firm pages read their
-- posts by chamber. The indexes match the page queries, which filter on
-- chamber_id + status and sort by created_at.

ALTER TABLE podcasts
  ADD COLUMN IF NOT EXISTS chamber_id UUID REFERENCES chambers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS articles_chamber_status_created_idx
  ON articles (chamber_id, status, created_at DESC)
  WHERE chamber_id IS NOT NULL;

-- The firm dashboard lists every status, newest first, so it needs the
-- created_at order without the status filter.
CREATE INDEX IF NOT EXISTS articles_chamber_created_idx
  ON articles (chamber_id, created_at DESC)
  WHERE chamber_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS podcasts_chamber_status_created_idx
  ON podcasts (chamber_id, status, created_at DESC)
  WHERE chamber_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS podcasts_chamber_created_idx
  ON podcasts (chamber_id, created_at DESC)
  WHERE chamber_id IS NOT NULL;
