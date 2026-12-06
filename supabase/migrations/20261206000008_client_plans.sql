-- Client plans: browse free, a paid subscription unlocks every profile.
--
-- The four client rows in the table were dollar-era junk (₦1 and ₦3 in a naira
-- column, plus two empties), and the pricing page never rendered them because
-- it only drew tiers that had hand-written copy in the page. The client tab was
-- therefore blank.
--
-- `price_pending` makes "the price is not decided yet" a fact in the data rather
-- than something inferred from a zero. The client subscription amount is Tobi's
-- to set; until then the card says so and cannot be bought.

ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS price_pending BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.plans.price_pending IS
  'True when the amount is not decided: the surface shows "Pricing under review" and refuses checkout.';

DELETE FROM public.plans WHERE role = 'client';

INSERT INTO public.plans
  (role, name, price, price_usd, tier_key, period, description, recommended, sort_order, price_pending, features)
VALUES
  ('client', 'Free', 0, NULL, 'client_free', '', 
   'Browse the directory freely and open two lawyer profiles in full.',
   false, 0, false,
   '[{"name":"Search by practice area, location and budget","included":true},{"name":"Two full lawyer profiles","included":true},{"name":"Save lawyers to a shortlist","included":true},{"name":"Unlimited profiles","included":false}]'::jsonb),
  ('client', 'Premium', 0, NULL, 'client_premium', '/ year',
   'Everything in Free, plus every lawyer profile with no limit, so a matter can be compared properly before anyone is contacted.',
   true, 1, true,
   '[{"name":"Search by practice area, location and budget","included":true},{"name":"Every lawyer profile, no limit","included":true},{"name":"Save lawyers to a shortlist","included":true},{"name":"Unlimited profiles","included":true}]'::jsonb);
