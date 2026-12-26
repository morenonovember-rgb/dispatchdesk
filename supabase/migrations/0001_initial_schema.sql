-- DispatchDesk Canonical Schema Migration (0001_initial_schema.sql)
-- Architect-owned single source of truth for all tables, enums, indexes, and triggers.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'org_role') then
    create type public.org_role as enum ('owner', 'admin', 'dispatcher', 'viewer');
  end if;

  if not exists (select 1 from pg_type where typname = 'shipment_status') then
    create type public.shipment_status as enum (
      'draft',
      'booked',
      'in_transit',
      'out_for_delivery',
      'delivered',
      'exception',
      'cancelled'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'exception_type') then
    create type public.exception_type as enum (
      'delay',
      'damaged',
      'lost',
      'customs_hold',
      'address_issue',
      'weather',
      'refused',
      'other'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'exception_severity') then
    create type public.exception_severity as enum ('low', 'medium', 'high', 'critical');
  end if;

  if not exists (select 1 from pg_type where typname = 'exception_status') then
    create type public.exception_status as enum ('open', 'investigating', 'resolved', 'escalated');
  end if;

  if not exists (select 1 from pg_type where typname = 'shipment_event_type') then
    create type public.shipment_event_type as enum (
      'created',
      'status_changed',
      'updated',
      'exception_opened',
      'exception_updated',
      'exception_resolved',
      'note_added',
      'assignment_changed'
    );
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.org_role not null default 'viewer',
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  tracking_number text not null check (char_length(trim(tracking_number)) between 3 and 80),
  reference_code text,
  carrier_name text not null check (char_length(trim(carrier_name)) between 2 and 100),
  service_level text not null default 'standard',
  status public.shipment_status not null default 'draft',
  origin_address jsonb not null,
  destination_address jsonb not null,
  shipper_name text not null check (char_length(trim(shipper_name)) between 1 and 120),
  consignee_name text not null check (char_length(trim(consignee_name)) between 1 and 120),
  weight_kg numeric(10, 2) check (weight_kg is null or weight_kg >= 0),
  package_count integer not null default 1 check (package_count >= 1),
  estimated_delivery_at timestamptz,
  actual_delivery_at timestamptz,
  assigned_dispatcher_id uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, tracking_number),
  unique (organization_id, id)
);

create table if not exists public.delivery_exceptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  shipment_id uuid not null,
  exception_type public.exception_type not null,
  severity public.exception_severity not null default 'medium',
  status public.exception_status not null default 'open',
  title text not null check (char_length(trim(title)) between 3 and 160),
  description text not null check (char_length(trim(description)) between 3 and 4000),
  resolution_notes text,
  reported_by uuid references auth.users(id) on delete set null,
  assigned_to uuid references auth.users(id) on delete set null,
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Composite FK guarantees an exception can never link to another organization's shipment.
  foreign key (organization_id, shipment_id)
    references public.shipments(organization_id, id)
    on delete cascade
);

create table if not exists public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  shipment_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  event_type public.shipment_event_type not null,
  summary text not null check (char_length(trim(summary)) between 1 and 500),
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  -- Composite FK guarantees an event can never attach to another organization's shipment.
  foreign key (organization_id, shipment_id)
    references public.shipments(organization_id, id)
    on delete cascade
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists idx_org_members_user_id
  on public.organization_members (user_id);

create index if not exists idx_shipments_org_status
  on public.shipments (organization_id, status);

create index if not exists idx_shipments_org_created_at
  on public.shipments (organization_id, created_at desc);

create index if not exists idx_shipments_org_eta
  on public.shipments (organization_id, estimated_delivery_at);

create index if not exists idx_exceptions_org_status_severity
  on public.delivery_exceptions (organization_id, status, severity);

create index if not exists idx_exceptions_org_shipment
  on public.delivery_exceptions (organization_id, shipment_id);

create index if not exists idx_shipment_events_org_shipment_occurred
  on public.shipment_events (organization_id, shipment_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_shipments_updated_at on public.shipments;
create trigger trg_shipments_updated_at
  before update on public.shipments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_delivery_exceptions_updated_at on public.delivery_exceptions;
create trigger trg_delivery_exceptions_updated_at
  before update on public.delivery_exceptions
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, public.profiles.full_name),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
