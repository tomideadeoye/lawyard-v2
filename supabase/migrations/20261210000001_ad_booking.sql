-- Self-serve advertising.
--
-- Tobi asked for a form where an advertiser submits a creative at the exact
-- size, picks a placement and pays. That needs three things the schema did not
-- have: a sellable spec per placement (size + price), a review state on a
-- booking, and a way to target a category.
--
-- Prices are deliberately NULL. The slot prices are Tobi's to set, not ours to
-- invent; until he sets one the placement is not sellable and the public form
-- refuses it. The mechanism ships, the number waits for the person who owns it.

-- 1. The sellable spec, one row per placement.
CREATE TABLE IF NOT EXISTS ad_placements (
  placement    TEXT PRIMARY KEY,
  label        TEXT NOT NULL,
  width        INTEGER NOT NULL,
  height       INTEGER NOT NULL,
  -- Naira, for a 30-day flight. NULL means "not priced yet" — not "free".
  price_ngn    INTEGER CHECK (price_ngn IS NULL OR price_ngn > 0),
  is_sellable  BOOLEAN NOT NULL DEFAULT false,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE ad_placements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read ad specs" ON ad_placements;
CREATE POLICY "Anyone can read ad specs"
  ON ad_placements FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage ad specs" ON ad_placements;
CREATE POLICY "Admins manage ad specs"
  ON ad_placements FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

INSERT INTO ad_placements (placement, label, width, height) VALUES
  ('home-header',     'Site header banner',          728,  90),
  ('home-vertical-1', 'Front page shelf slot 1',     300, 250),
  ('home-vertical-2', 'Front page shelf slot 2',     300, 250),
  ('home-vertical-3', 'Front page shelf slot 3',     300, 250),
  ('home-strip',      'Front page strip',            970,  90),
  ('article-before',  'Article — above the body',    460, 300),
  ('article-after',   'Article — below the body',    460, 300),
  ('article-bottom',  'Article — under the comments',728,  90),
  ('sidebar',         'Article — sidebar',           300, 250),
  ('footer-banner',   'Article — footer strip',      970,  90)
ON CONFLICT (placement) DO NOTHING;

-- 2. Booking state on the creative itself, so there is one table to render from.
ALTER TABLE ad_slots ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE ad_slots ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE ad_slots ADD COLUMN IF NOT EXISTS advertiser_name TEXT;
ALTER TABLE ad_slots ADD COLUMN IF NOT EXISTS advertiser_email TEXT;
ALTER TABLE ad_slots ADD COLUMN IF NOT EXISTS price_paid_ngn INTEGER;
ALTER TABLE ad_slots ADD COLUMN IF NOT EXISTS payment_reference TEXT;
ALTER TABLE ad_slots ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

ALTER TABLE ad_slots DROP CONSTRAINT IF EXISTS ad_slots_review_status_check;
ALTER TABLE ad_slots
  ADD CONSTRAINT ad_slots_review_status_check
  CHECK (review_status IN ('pending', 'approved', 'rejected'));

-- One reference can only pay for one booking.
CREATE UNIQUE INDEX IF NOT EXISTS idx_ad_slots_payment_reference
  ON ad_slots (payment_reference)
  WHERE payment_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ad_slots_category
  ON ad_slots (placement, category)
  WHERE is_active;

-- Existing rows predate review: they are live, therefore approved.
UPDATE ad_slots SET review_status = 'approved' WHERE review_status IS NULL;

-- 3. The public read policy must not leak an unpaid or unapproved submission.
-- A pending booking carries an advertiser's creative and a destination that
-- nobody has looked at yet; serving it because `is_active` happens to be true
-- would publish an ad before it was paid for or reviewed.
DROP POLICY IF EXISTS "Anyone can view live ads" ON ad_slots;
CREATE POLICY "Anyone can view live ads"
  ON ad_slots FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    OR (
      review_status = 'approved'
      AND is_active
      AND (starts_at IS NULL OR starts_at <= now())
      AND (ends_at IS NULL OR ends_at > now())
    )
  );
