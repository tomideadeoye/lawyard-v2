-- Listing continuity.
--
-- Two things went wrong around account deletion:
--
--   * `lawyer_verifications.user_id` cascaded from `profiles`, and `profiles`
--     cascades from `auth.users`. Deleting an account therefore erased the
--     verification record with it — the audit trail of who was checked, when and
--     by whom vanished silently.
--   * `lawyers.id` had no foreign key at all, so deleting a profile could leave a
--     listing pointing at a user who no longer exists. A verified orphan stays
--     visible in the directory forever.
--
-- Both constraints are now RESTRICT: an account with a listing or verification
-- history cannot be deleted by accident. Removing one is a deliberate act —
-- null out or anonymise the personal fields first (SCN, phone, name) and keep the
-- record, which is what an audit trail is for.
--
-- The same migration backfills a listing for every lawyer who signed up before
-- listings could be saved. Those people filled the form and were shown a success
-- message while the write was rejected. Their rows start as `pending` with no
-- SCN or year of call: they exist, they are not public, and the wizard now opens
-- with their name and email already in place so completing verification is one
-- short step.

-- ---------------------------------------------------------------------------
-- Keep verification history when a profile is removed
-- ---------------------------------------------------------------------------
alter table public.lawyer_verifications
  drop constraint if exists lawyer_verifications_user_id_fkey;

alter table public.lawyer_verifications
  add constraint lawyer_verifications_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete restrict;

-- ---------------------------------------------------------------------------
-- A listing must belong to a real profile
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.lawyers'::regclass
      and conname = 'lawyers_id_profile_fkey'
  ) then
    alter table public.lawyers
      add constraint lawyers_id_profile_fkey
      foreign key (id) references public.profiles(id) on delete restrict;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Backfill listings for lawyers who signed up before saving worked
-- ---------------------------------------------------------------------------
insert into public.lawyers (id, name, email, verification_status)
select p.id, coalesce(nullif(trim(p.full_name), ''), u.email), u.email, 'pending'
from public.profiles p
join auth.users u on u.id = p.id
where p.role = 'lawyer'
  and u.created_at < '2026-11-26'
  and not exists (select 1 from public.lawyers l where l.id = p.id)
on conflict (id) do nothing;
