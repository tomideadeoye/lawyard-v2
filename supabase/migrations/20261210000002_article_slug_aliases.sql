-- Legacy article URLs that still receive traffic.
--
-- WordPress served every post at /news/<slug>/ and gave a post a new slug
-- whenever an editor changed its title, remembering the old one in postmeta
-- (`_wp_old_slug`). Those old URLs stay in Google's index and in other people's
-- links for years.
--
-- `/news/<slug>` already resolves the current slug exactly. This table catches
-- the renames: 152 slugs taken from the WordPress export, mapped to the slug the
-- article now lives at. The route reads it only after an exact match fails.
--
-- Public read: the lookup happens on an anonymous request.

CREATE TABLE IF NOT EXISTS article_slug_aliases (
  from_slug TEXT PRIMARY KEY,
  to_slug TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE article_slug_aliases IS
  'Legacy WordPress slugs (_wp_old_slug). /news/<from_slug> 301s to /insights/<to_slug>.';

ALTER TABLE article_slug_aliases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Aliases are public" ON article_slug_aliases;
CREATE POLICY "Aliases are public"
  ON article_slug_aliases FOR SELECT
  USING (true);
