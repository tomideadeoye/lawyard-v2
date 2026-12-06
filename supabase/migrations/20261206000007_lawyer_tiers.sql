-- The agreed lawyer tiers: Basic $50, Premium $100, yearly, no free tier.
--
-- `plans.price` is the amount charged in naira. The naira figure is Tobi's to
-- set and is not in the record, so the new rows carry 0 there and the USD price
-- in `price_usd`; the surface shows the dollar figure and refuses to sell until
-- the naira amount is filled in. That is deliberate: converting at a guessed
-- rate would invent a price.
--
-- `tier_key` is what the Paystack webhook writes to `profiles.subscription_tier`.
-- Direct contact is granted to `premium` (and the legacy paid tiers); `basic` is
-- discoverable but not contactable.

ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS price_usd NUMERIC,
  ADD COLUMN IF NOT EXISTS tier_key TEXT;

DELETE FROM public.plans WHERE role = 'lawyer';

INSERT INTO public.plans
  (role, name, price, price_usd, tier_key, period, description, recommended, sort_order, features)
VALUES
  ('lawyer', 'Basic', 0, 50, 'basic', '/ year',
   'A complete, findable profile: practice areas with your experience, an introductory video, images and a claimable badge. Clients can find you; direct contact is part of Premium.',
   false, 0,
   '[{"name":"Three practice areas with years and work overview","included":true},{"name":"Introductory video","included":true},{"name":"Profile images","included":true},{"name":"Claimable verified badge","included":true},{"name":"Direct contact through Lawyard","included":false},{"name":"Website and social profile links","included":false},{"name":"Featured placement","included":false}]'::jsonb),
  ('lawyer', 'Premium', 0, 100, 'premium', '/ year',
   'Everything in Basic, plus direct contact, links to your website and social profiles, and featured placement in search.',
   true, 1,
   '[{"name":"Three practice areas with years and work overview","included":true},{"name":"Introductory video","included":true},{"name":"Profile images","included":true},{"name":"Claimable verified badge","included":true},{"name":"Direct contact through Lawyard","included":true},{"name":"Website and social profile links","included":true},{"name":"Featured placement","included":true}]'::jsonb);

COMMENT ON COLUMN public.plans.price_usd IS
  'Display price in US dollars. The naira charge is `price`; 0 means the naira figure is not set yet.';
COMMENT ON COLUMN public.plans.tier_key IS
  'Value written to profiles.subscription_tier on payment (basic, premium).';
