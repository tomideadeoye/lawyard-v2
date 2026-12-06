-- Practice-area experience.
--
-- Ranking was described as "years in the area the client searched", but
-- `lawyer_specialties` stored only the specialty id: no years, no overview, and
-- nothing to rank on. The listing form now captures both for up to three areas.
--
-- Years are optional for rows created before this migration (we never asked),
-- so the column is nullable and a missing value ranks below a stated one rather
-- than being treated as zero years of practice.

ALTER TABLE public.lawyer_specialties
  ADD COLUMN IF NOT EXISTS years_experience SMALLINT,
  ADD COLUMN IF NOT EXISTS overview TEXT;

ALTER TABLE public.lawyer_specialties
  DROP CONSTRAINT IF EXISTS lawyer_specialties_years_check;
ALTER TABLE public.lawyer_specialties
  ADD CONSTRAINT lawyer_specialties_years_check
  CHECK (years_experience IS NULL OR (years_experience >= 0 AND years_experience <= 70));

ALTER TABLE public.lawyer_specialties
  DROP CONSTRAINT IF EXISTS lawyer_specialties_overview_check;
ALTER TABLE public.lawyer_specialties
  ADD CONSTRAINT lawyer_specialties_overview_check
  CHECK (overview IS NULL OR char_length(overview) <= 600);

COMMENT ON COLUMN public.lawyer_specialties.years_experience IS
  'Years of practice in this area, used to rank search results for it. NULL means not stated.';
COMMENT ON COLUMN public.lawyer_specialties.overview IS
  'What the lawyer has done in this area; the check on an inflated years claim.';
