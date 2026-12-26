-- DispatchDesk Row-Level Security & RBAC Migration (0002_rls_policies.sql)
-- Strict multi-tenant isolation. No USING (true) or WITH CHECK (true) policies.
-- shipment_events is append-only (no UPDATE or DELETE policies).

-- ---------------------------------------------------------------------------
-- Enable & FORCE RLS on every tenant table
-- ---------------------------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.organizations force row level security;

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

alter table public.organization_members enable row level security;
alter table public.organization_members force row level security;

alter table public.shipments enable row level security;
alter table public.shipments force row level security;

alter table public.delivery_exceptions enable row level security;
alter table public.delivery_exceptions force row level security;

alter table public.shipment_events enable row level security;
alter table public.shipment_events force row level security;

-- ---------------------------------------------------------------------------
-- Non-recursive SECURITY DEFINER helper functions (pinned search_path)
-- ---------------------------------------------------------------------------

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_org_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_org_role(p_org_id uuid, p_roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_org_id
      and m.user_id = auth.uid()
      and m.role = any(p_roles)
  );
$$;

create or replace function public.create_organization_with_owner(
  p_name text,
  p_slug text
)
returns public.organizations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_org public.organizations;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.organizations (name, slug)
  values (trim(p_name), lower(trim(p_slug)))
  returning * into v_org;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org.id, v_user_id, 'owner');

  return v_org;
end;
$$;

create or replace function public.invite_organization_member_by_email(
  p_org_id uuid,
  p_email text,
  p_role public.org_role
)
returns table (
  id uuid,
  organization_id uuid,
  user_id uuid,
  role public.org_role,
  created_at timestamptz,
  email text,
  full_name text,
  avatar_url text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_profile public.profiles;
  v_member public.organization_members;
begin
  if v_actor_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not public.has_org_role(p_org_id, array['owner', 'admin']::public.org_role[]) then
    raise exception 'Only owners and admins can invite members' using errcode = '42501';
  end if;

  if p_role = 'owner' and not public.has_org_role(p_org_id, array['owner']::public.org_role[]) then
    raise exception 'Only an owner can assign the owner role' using errcode = '42501';
  end if;

  select p.*
    into v_profile
    from public.profiles p
   where lower(p.email) = lower(trim(p_email))
   limit 1;

  if not found then
    raise exception 'No registered user found with that email address' using errcode = 'P0002';
  end if;

  insert into public.organization_members (organization_id, user_id, role)
  values (p_org_id, v_profile.id, p_role)
  returning * into v_member;

  return query
  select
    v_member.id,
    v_member.organization_id,
    v_member.user_id,
    v_member.role,
    v_member.created_at,
    v_profile.email,
    v_profile.full_name,
    v_profile.avatar_url;
end;
$$;

revoke all on function public.is_org_member(uuid) from public;
grant execute on function public.is_org_member(uuid) to authenticated;

revoke all on function public.has_org_role(uuid, public.org_role[]) from public;
grant execute on function public.has_org_role(uuid, public.org_role[]) to authenticated;

revoke all on function public.create_organization_with_owner(text, text) from public;
grant execute on function public.create_organization_with_owner(text, text) to authenticated;

revoke all on function public.invite_organization_member_by_email(uuid, text, public.org_role) from public;
grant execute on function public.invite_organization_member_by_email(uuid, text, public.org_role) to authenticated;

-- ---------------------------------------------------------------------------
-- organizations policies
-- ---------------------------------------------------------------------------

drop policy if exists organizations_select_member on public.organizations;
create policy organizations_select_member
  on public.organizations
  for select
  to authenticated
  using (public.is_org_member(id));

drop policy if exists organizations_update_admin on public.organizations;
create policy organizations_update_admin
  on public.organizations
  for update
  to authenticated
  using (public.has_org_role(id, array['owner', 'admin']::public.org_role[]))
  with check (public.has_org_role(id, array['owner', 'admin']::public.org_role[]));

drop policy if exists organizations_delete_owner on public.organizations;
create policy organizations_delete_owner
  on public.organizations
  for delete
  to authenticated
  using (public.has_org_role(id, array['owner']::public.org_role[]));

-- Note: Direct INSERT into organizations is intentionally disallowed;
-- authenticated users create orgs atomically via public.create_organization_with_owner().

-- ---------------------------------------------------------------------------
-- profiles policies
-- ---------------------------------------------------------------------------

drop policy if exists profiles_select_self_or_comember on public.profiles;
create policy profiles_select_self_or_comember
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.organization_members m_target
      join public.organization_members m_self
        on m_self.organization_id = m_target.organization_id
      where m_target.user_id = profiles.id
        and m_self.user_id = auth.uid()
    )
  );

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- organization_members policies
-- ---------------------------------------------------------------------------

drop policy if exists org_members_select_member on public.organization_members;
create policy org_members_select_member
  on public.organization_members
  for select
  to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists org_members_insert_admin on public.organization_members;
create policy org_members_insert_admin
  on public.organization_members
  for insert
  to authenticated
  with check (
    public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
    and (
      role <> 'owner'
      or public.has_org_role(organization_id, array['owner']::public.org_role[])
    )
  );

drop policy if exists org_members_update_admin on public.organization_members;
create policy org_members_update_admin
  on public.organization_members
  for update
  to authenticated
  using (
    public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
    and (
      role <> 'owner'
      or public.has_org_role(organization_id, array['owner']::public.org_role[])
    )
    and user_id <> auth.uid()
  )
  with check (
    public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
    and (
      role <> 'owner'
      or public.has_org_role(organization_id, array['owner']::public.org_role[])
    )
    and user_id <> auth.uid()
  );

drop policy if exists org_members_delete_admin on public.organization_members;
create policy org_members_delete_admin
  on public.organization_members
  for delete
  to authenticated
  using (
    public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
    and (
      role <> 'owner'
      or public.has_org_role(organization_id, array['owner']::public.org_role[])
    )
    and user_id <> auth.uid()
  );

-- ---------------------------------------------------------------------------
-- shipments policies
-- ---------------------------------------------------------------------------

drop policy if exists shipments_select_member on public.shipments;
create policy shipments_select_member
  on public.shipments
  for select
  to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists shipments_insert_dispatcher on public.shipments;
create policy shipments_insert_dispatcher
  on public.shipments
  for insert
  to authenticated
  with check (
    public.has_org_role(organization_id, array['owner', 'admin', 'dispatcher']::public.org_role[])
    and created_by = auth.uid()
  );

drop policy if exists shipments_update_dispatcher on public.shipments;
create policy shipments_update_dispatcher
  on public.shipments
  for update
  to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'dispatcher']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'dispatcher']::public.org_role[]));

drop policy if exists shipments_delete_admin on public.shipments;
create policy shipments_delete_admin
  on public.shipments
  for delete
  to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

-- ---------------------------------------------------------------------------
-- delivery_exceptions policies
-- ---------------------------------------------------------------------------

drop policy if exists exceptions_select_member on public.delivery_exceptions;
create policy exceptions_select_member
  on public.delivery_exceptions
  for select
  to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists exceptions_insert_dispatcher on public.delivery_exceptions;
create policy exceptions_insert_dispatcher
  on public.delivery_exceptions
  for insert
  to authenticated
  with check (
    public.has_org_role(organization_id, array['owner', 'admin', 'dispatcher']::public.org_role[])
    and reported_by = auth.uid()
  );

drop policy if exists exceptions_update_dispatcher on public.delivery_exceptions;
create policy exceptions_update_dispatcher
  on public.delivery_exceptions
  for update
  to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin', 'dispatcher']::public.org_role[]))
  with check (public.has_org_role(organization_id, array['owner', 'admin', 'dispatcher']::public.org_role[]));

drop policy if exists exceptions_delete_admin on public.delivery_exceptions;
create policy exceptions_delete_admin
  on public.delivery_exceptions
  for delete
  to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[]));

-- ---------------------------------------------------------------------------
-- shipment_events policies (append-only immutable audit log)
-- ---------------------------------------------------------------------------

drop policy if exists shipment_events_select_member on public.shipment_events;
create policy shipment_events_select_member
  on public.shipment_events
  for select
  to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists shipment_events_insert_dispatcher on public.shipment_events;
create policy shipment_events_insert_dispatcher
  on public.shipment_events
  for insert
  to authenticated
  with check (
    public.has_org_role(organization_id, array['owner', 'admin', 'dispatcher']::public.org_role[])
    and actor_id = auth.uid()
  );

-- Intentionally NO UPDATE or DELETE policies on public.shipment_events.
