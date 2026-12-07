-- Front-page advertising slots, agreed with Tobi on 5 December 2026.
--
-- The original table carried the four WordPress placements. The review asked for
-- a banner in the header, three across above the legislations shelf, and a strip
-- between sections, each priced separately — so the whitelist has to widen
-- before the admin screen can book them.
--
-- The CHECK stays a CHECK (not an enum) so this remains a one-line change if the
-- front page is redesigned again.
ALTER TABLE ad_slots DROP CONSTRAINT IF EXISTS ad_slots_placement_check;

ALTER TABLE ad_slots
  ADD CONSTRAINT ad_slots_placement_check CHECK (
    placement IN (
      'article-before',
      'article-after',
      'article-bottom',
      'sidebar',
      'home-header',
      'home-vertical-1',
      'home-vertical-2',
      'home-vertical-3',
      'home-strip',
      'footer-banner'
    )
  );
