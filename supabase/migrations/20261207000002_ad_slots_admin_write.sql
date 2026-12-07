-- Ad creatives could not be written by an admin session at all.
--
-- The original policy was `FOR ALL TO authenticated` with
-- `USING (auth.role() = 'service_role')`. A JWT that reaches that policy is
-- always `authenticated` — `service_role` never passes through it, it bypasses
-- RLS entirely — so the condition could never be true. Every create, edit,
-- pause and delete from `/admin/ads` failed as an RLS violation, logged as an
-- empty object, and the page re-rendered as if nothing had happened. The three
-- seed rows exist only because the migration ran as the table owner.
--
-- The read policy had the mirror-image flaw: it exposed live creatives to
-- everyone (correct) but nothing else to anyone, so a paused ad disappeared
-- from the admin list that is meant to manage it.
--
-- This uses the same admin test as every other table in this schema
-- (`20260615000001_add_admin_rls_policies.sql`) rather than inventing a helper.

DROP POLICY IF EXISTS "Service role manages ads" ON ad_slots;

DROP POLICY IF EXISTS "Admins manage ads" ON ad_slots;
CREATE POLICY "Admins manage ads"
  ON ad_slots FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );

DROP POLICY IF EXISTS "Anyone can view live ads" ON ad_slots;
CREATE POLICY "Anyone can view live ads"
  ON ad_slots FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    OR (
      is_active
      AND (starts_at IS NULL OR starts_at <= now())
      AND (ends_at IS NULL OR ends_at > now())
    )
  );
