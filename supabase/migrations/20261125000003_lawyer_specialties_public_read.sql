-- Lawyer practice areas were invisible to anonymous visitors.
--
-- schema.sql declares a permissive read policy on lawyer_specialties, but the
-- live table filters everything out for the anon role: a direct select returns
-- an empty array while the service role sees rows. Every public lawyer page
-- therefore rendered no practice areas, and lib/directory/api.ts masked it by
-- falling back to "General Practice" — so the directory showed the same invented
-- area on every profile and specialty filtering could never match anything.
--
-- Re-assert the policy and the grant explicitly, scoped to the reading roles.

ALTER TABLE lawyer_specialties ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lawyer specialties are publicly readable" ON lawyer_specialties;
CREATE POLICY "Lawyer specialties are publicly readable"
  ON lawyer_specialties FOR SELECT TO anon, authenticated
  USING (true);

GRANT SELECT ON lawyer_specialties TO anon, authenticated;
