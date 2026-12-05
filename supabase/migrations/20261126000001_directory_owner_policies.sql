-- Directory ownership policies.
--
-- The live database grew these tables outside this repository, and the row-level
-- policies that came with them never matched the product rules:
--
--   * `lawyers` had no INSERT policy at all, so no lawyer could ever create a
--     listing — the form reported success while the write was rejected.
--   * `lawyers` was readable by `public` with `using (true)`, so unverified
--     listings (and their contact details) were served by the API to anyone.
--   * `chambers` was readable with `true`, so draft firms were public.
--   * `lawyer_specialties` was read-only, so saving a listing could not attach
--     practice areas even once the profile row existed.
--   * `chamber_admins` could only be written by the service role, which left a
--     firm's own dashboard unable to add a co-admin.
--
-- These policies are the intended posture: owners write their own rows, the
-- public reads only what is published, and admins read everything.

-- ---------------------------------------------------------------------------
-- lawyers: verified rows are public, owners see and edit their own
-- ---------------------------------------------------------------------------
alter table public.lawyers enable row level security;

drop policy if exists "Directory data is publicly readable" on public.lawyers;
drop policy if exists "Directory listings are public once verified" on public.lawyers;
create policy "Directory listings are public once verified"
  on public.lawyers for select
  using (
    verification_status = 'verified'
    or id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

drop policy if exists "Lawyers can create their own listing" on public.lawyers;
create policy "Lawyers can create their own listing"
  on public.lawyers for insert
  with check (id = auth.uid());

drop policy if exists "Lawyers can update their own listing" on public.lawyers;
create policy "Lawyers can update their own listing"
  on public.lawyers for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- lawyer_specialties: the owner of the listing writes the rows
-- ---------------------------------------------------------------------------
alter table public.lawyer_specialties enable row level security;

drop policy if exists "Lawyers manage their own specialties" on public.lawyer_specialties;
create policy "Lawyers manage their own specialties"
  on public.lawyer_specialties for all
  using (lawyer_id = auth.uid())
  with check (lawyer_id = auth.uid());

-- ---------------------------------------------------------------------------
-- chambers: published firms are public, drafts belong to their admins
-- ---------------------------------------------------------------------------
alter table public.chambers enable row level security;

drop policy if exists "Chambers are publicly readable" on public.chambers;
drop policy if exists "Published chambers are public" on public.chambers;
create policy "Published chambers are public"
  on public.chambers for select
  using (
    published_at is not null
    or user_id = auth.uid()
    or exists (select 1 from public.chamber_admins ca where ca.chamber_id = chambers.id and ca.user_id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ---------------------------------------------------------------------------
-- chamber_admins: the owner manages the firm's admins
-- ---------------------------------------------------------------------------
alter table public.chamber_admins enable row level security;

drop policy if exists "Firm owners manage admins" on public.chamber_admins;
create policy "Firm owners manage admins"
  on public.chamber_admins for all
  using (
    user_id = auth.uid()
    or exists (select 1 from public.chambers c where c.id = chamber_admins.chamber_id and c.user_id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  )
  with check (
    user_id = auth.uid()
    or exists (select 1 from public.chambers c where c.id = chamber_admins.chamber_id and c.user_id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );
