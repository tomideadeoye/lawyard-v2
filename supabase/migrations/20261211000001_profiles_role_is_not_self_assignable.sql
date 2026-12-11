-- Role and subscription are not self-assignable.
--
-- `profiles` allows its owner to UPDATE the row ("Users can edit own profile"),
-- and that policy carries no column restriction. The consequence was verified
-- on 11 Dec 2026: a freshly created client account sent one authenticated
-- request setting its own `role` to 'admin' and the database accepted it
-- silently. The same hole covered `subscription_tier`, `subscription_status`
-- and `subscription_expires_at`, which is a paid plan for free.
--
-- The application no longer trusts these columns for privilege — auth
-- `app_metadata.role` is the authority, and it can only be written by the
-- service role. This migration closes the hole at the source so the next
-- reader of the schema does not have to know that.
--
-- Nothing in the product writes these columns as the user: signup sets the
-- default, and every tier change is performed by a payment webhook holding the
-- service role. A legitimate write therefore still passes.

CREATE OR REPLACE FUNCTION public.profiles_guard_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  -- Migrations and the SQL editor carry no JWT; the service role carries its
  -- own. Both are trusted writers, and everything the product does on a user's
  -- behalf happens through one of them.
  IF caller_role = '' OR caller_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'role cannot be changed from a user session'
      USING ERRCODE = 'insufficient_privilege',
            HINT = 'Roles are assigned by the service role; ask an operator.';
  END IF;

  IF NEW.subscription_tier IS DISTINCT FROM OLD.subscription_tier
     OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
     OR NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at THEN
    RAISE EXCEPTION 'subscription cannot be changed from a user session'
      USING ERRCODE = 'insufficient_privilege',
            HINT = 'Subscriptions are written by the payment webhook, never by the browser.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_guard_privileged_columns ON public.profiles;

CREATE TRIGGER profiles_guard_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.profiles_guard_privileged_columns();

COMMENT ON FUNCTION public.profiles_guard_privileged_columns() IS
  'Blocks self-assignment of role and subscription columns on profiles. Service role and migrations pass.';
