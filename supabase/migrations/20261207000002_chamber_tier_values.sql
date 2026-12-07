-- The firm tier was rejected by the table, and nothing said so.
--
-- `chambers.subscription_tier` only accepted ('free','premium_package',
-- 'enterprise'), so writing 'premium' — the tier the firm plan maps to — failed
-- the check constraint. The update was fire-and-forget, so a firm could pay and
-- stay on `free` with no error anywhere: the webhook answered 200 and the row
-- never changed.
--
-- The allowed values now match the tiers the product actually has, and the grant
-- path checks its own writes so a constraint can never fail silently again.

ALTER TABLE public.chambers
  DROP CONSTRAINT IF EXISTS chambers_subscription_tier_check;

ALTER TABLE public.chambers
  ADD CONSTRAINT chambers_subscription_tier_check
  CHECK (subscription_tier IN (
    'free', 'basic', 'silver', 'premium_single', 'premium', 'premium_package', 'enterprise'
  ));
