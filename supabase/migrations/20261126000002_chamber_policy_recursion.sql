-- Break the chambers ↔ chamber_admins policy recursion.
--
-- `chambers` asked whether the caller is an admin of the firm, and
-- `chamber_admins` asked whether the caller owns the firm. PostgreSQL evaluates
-- each policy's subqueries with the referenced table's policies applied, so the
-- two policies called each other until the planner gave up with
-- "infinite recursion detected in policy". Every firm read then failed, including
-- the public one.
--
-- The fix is the standard one: membership questions are answered by SECURITY
-- DEFINER functions, which run as the table owner and therefore bypass row-level
-- security inside the function. Policies call the function; the function does not
-- call a policy.

create or replace function public.is_directory_admin(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = uid and role = 'admin');
$$;

create or replace function public.is_chamber_admin(target_chamber uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chamber_admins
    where chamber_id = target_chamber and user_id = uid
  );
$$;

create or replace function public.is_chamber_owner(target_chamber uuid, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chambers
    where id = target_chamber and user_id = uid
  );
$$;

revoke all on function public.is_directory_admin(uuid) from public;
revoke all on function public.is_chamber_admin(uuid, uuid) from public;
revoke all on function public.is_chamber_owner(uuid, uuid) from public;
grant execute on function public.is_directory_admin(uuid) to anon, authenticated;
grant execute on function public.is_chamber_admin(uuid, uuid) to anon, authenticated;
grant execute on function public.is_chamber_owner(uuid, uuid) to anon, authenticated;

-- chambers
drop policy if exists "Published chambers are public" on public.chambers;
create policy "Published chambers are public"
  on public.chambers for select
  using (
    published_at is not null
    or user_id = auth.uid()
    or public.is_chamber_admin(id, auth.uid())
    or public.is_directory_admin(auth.uid())
  );

-- chamber_admins
drop policy if exists "Firm owners manage admins" on public.chamber_admins;
create policy "Firm owners manage admins"
  on public.chamber_admins for all
  using (
    user_id = auth.uid()
    or public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_directory_admin(auth.uid())
  )
  with check (
    user_id = auth.uid()
    or public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_directory_admin(auth.uid())
  );

-- Existing policies on the related tables repeat the same subqueries; point them
-- at the helpers too, so a firm admin read cannot recurse through another table.
drop policy if exists "Firm admins read inquiries" on public.chamber_inquiries;
create policy "Firm admins read inquiries"
  on public.chamber_inquiries for select
  using (
    public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_chamber_admin(chamber_id, auth.uid())
  );

drop policy if exists "Firm admins mark inquiries read" on public.chamber_inquiries;
create policy "Firm admins mark inquiries read"
  on public.chamber_inquiries for update
  using (
    public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_chamber_admin(chamber_id, auth.uid())
  )
  with check (
    public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_chamber_admin(chamber_id, auth.uid())
  );

drop policy if exists "Members and firm admins read memberships" on public.chamber_members;
create policy "Members and firm admins read memberships"
  on public.chamber_members for select
  using (
    lawyer_id = auth.uid()
    or public.is_chamber_admin(chamber_id, auth.uid())
    or public.is_chamber_owner(chamber_id, auth.uid())
  );

drop policy if exists "Firm admins read invites" on public.chamber_invites;
create policy "Firm admins read invites"
  on public.chamber_invites for select
  using (
    public.is_chamber_admin(chamber_id, auth.uid())
    or public.is_chamber_owner(chamber_id, auth.uid())
  );

drop policy if exists "Chamber admins can update their chamber" on public.chambers;
create policy "Chamber admins can update their chamber"
  on public.chambers for update
  using (public.is_chamber_admin(id, auth.uid()))
  with check (public.is_chamber_admin(id, auth.uid()));

drop policy if exists "Firm admins manage practice areas" on public.chamber_specialties;
create policy "Firm admins manage practice areas"
  on public.chamber_specialties for all
  using (
    public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_chamber_admin(chamber_id, auth.uid())
  )
  with check (
    public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_chamber_admin(chamber_id, auth.uid())
  );

drop policy if exists "Firm admins manage matters" on public.chamber_matters;
create policy "Firm admins manage matters"
  on public.chamber_matters for all
  using (
    public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_chamber_admin(chamber_id, auth.uid())
  )
  with check (
    public.is_chamber_owner(chamber_id, auth.uid())
    or public.is_chamber_admin(chamber_id, auth.uid())
  );
