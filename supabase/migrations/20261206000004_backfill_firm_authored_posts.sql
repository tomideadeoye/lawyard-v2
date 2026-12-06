-- Backfill firm authorship for posts written before the Content Studio
-- started recording `chamber_id`.
--
-- Conservative on purpose: only attach a post when the author manages exactly
-- one firm and is not platform staff. A user who manages several firms gets no
-- automatic attachment because there is no way to know which firm the post was
-- written for, and a wrong firm page is worse than a missing one.
-- Corporate posts keep their brand attribution and are excluded.

WITH managed AS (
  SELECT
    user_id,
    count(DISTINCT chamber_id) AS firm_count,
    (array_agg(DISTINCT chamber_id))[1] AS chamber_id
  FROM (
    SELECT user_id, id AS chamber_id
    FROM chambers
    WHERE user_id IS NOT NULL
    UNION
    SELECT user_id, chamber_id
    FROM chamber_admins
    WHERE user_id IS NOT NULL
  ) memberships
  GROUP BY user_id
),
eligible AS (
  SELECT managed.user_id, managed.chamber_id
  FROM managed
  JOIN profiles ON profiles.id = managed.user_id
  WHERE managed.firm_count = 1
    AND coalesce(profiles.role, '') <> 'admin'
)
UPDATE articles
SET chamber_id = eligible.chamber_id
FROM eligible
WHERE articles.author_id = eligible.user_id
  AND articles.chamber_id IS NULL
  AND coalesce(articles.article_type, '') <> 'corporate_post';

WITH managed AS (
  SELECT
    user_id,
    count(DISTINCT chamber_id) AS firm_count,
    (array_agg(DISTINCT chamber_id))[1] AS chamber_id
  FROM (
    SELECT user_id, id AS chamber_id
    FROM chambers
    WHERE user_id IS NOT NULL
    UNION
    SELECT user_id, chamber_id
    FROM chamber_admins
    WHERE user_id IS NOT NULL
  ) memberships
  GROUP BY user_id
),
eligible AS (
  SELECT managed.user_id, managed.chamber_id
  FROM managed
  JOIN profiles ON profiles.id = managed.user_id
  WHERE managed.firm_count = 1
    AND coalesce(profiles.role, '') <> 'admin'
)
UPDATE podcasts
SET chamber_id = eligible.chamber_id
FROM eligible
WHERE podcasts.author_id = eligible.user_id
  AND podcasts.chamber_id IS NULL;
