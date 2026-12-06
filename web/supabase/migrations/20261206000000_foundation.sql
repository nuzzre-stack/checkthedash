-- Check the Dash: foundation schema.
--
-- A family has up to two parents and any number of "people you look after"
-- (kids, an aging parent, anyone). A person can later get their own login,
-- and that login sees only that person's page.
--
-- Security rules, enforced here in the database so no app bug can skip them:
--   * Every table has row-level security on. Nothing is readable without a policy.
--   * Parents must finish two-step sign-in (Supabase "aal2") before they can
--     read or change anything in their family.
--   * A person's own login sees only their own page and their family's name.
--   * Billing columns can only be changed by the server (Stripe webhook), never
--     from the browser.
--   * No Social Security numbers or card numbers are stored anywhere.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  created_at timestamptz not null default now()
);

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Billing. Written only by the server with the secret key (Stripe milestone).
  trial_ends_at timestamptz not null default (now() + interval '30 days'),
  subscription_status text not null default 'trialing'
    check (subscription_status in ('trialing', 'active', 'past_due', 'canceled', 'expired')),
  founding_price boolean not null default false,
  stripe_customer_id text unique
);

-- A "person you look after". Called people, not kids, so aging parents fit.
create table public.people (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  relationship text not null default 'child'
    check (relationship in ('child', 'parent', 'grandparent', 'partner', 'other')),
  birthday date,
  created_at timestamptz not null default now()
);
create index people_family_idx on public.people (family_id);

create type public.family_role as enum ('parent', 'member');

-- Who can sign in to a family. A parent sees everything in the family.
-- A member is the login for exactly one person and sees only that person.
create table public.family_members (
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.family_role not null,
  person_id uuid unique references public.people (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (family_id, user_id),
  check ((role = 'parent' and person_id is null) or (role = 'member' and person_id is not null))
);
create index family_members_user_idx on public.family_members (user_id);

-- An emailed invitation: the second parent, or a login for one person.
-- Only a hash of the link's secret is stored.
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254),
  role public.family_role not null,
  person_id uuid references public.people (id) on delete cascade,
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  check ((role = 'parent' and person_id is null) or (role = 'member' and person_id is not null))
);
create index invites_family_idx on public.invites (family_id);

-- ---------------------------------------------------------------- helpers
-- security definer so policies can look at family_members without
-- recursing into family_members' own policies. search_path is pinned.

create function public.has_two_step() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;

-- True when the signed-in user is a parent of the family AND finished two-step sign-in.
create function public.is_parent(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_two_step() and exists (
    select 1 from public.family_members m
    where m.family_id = fid and m.user_id = auth.uid() and m.role = 'parent')
$$;

-- True for a parent (with two-step) or a person's own login in this family.
create function public.is_in_family(fid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = fid and m.user_id = auth.uid()
      and (m.role = 'member' or public.has_two_step()))
$$;

-- True when the signed-in user may see this person's page.
create function public.can_see_person(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.people p
    join public.family_members m on m.family_id = p.family_id and m.user_id = auth.uid()
    where p.id = pid
      and ((m.role = 'parent' and public.has_two_step()) or m.person_id = pid))
$$;

-- True when the signed-in user and `other` are in the same family
-- (so a parent can see the other parent's name).
create function public.shares_family(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members a
    join public.family_members b on b.family_id = a.family_id
    where a.user_id = auth.uid() and b.user_id = other
      and (a.role = 'member' or public.has_two_step()))
$$;

-- ---------------------------------------------------------------- triggers

-- Every new account gets a profile row, named from the sign-up form.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(btrim(new.raw_user_meta_data ->> 'display_name'), ''), 60));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A family has at most two parents.
create function public.check_parent_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'parent' and (
    select count(*) from public.family_members
    where family_id = new.family_id and role = 'parent') >= 2 then
    raise exception 'A family can have two parents.' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger family_members_parent_limit
  before insert on public.family_members
  for each row execute function public.check_parent_limit();

-- An invite or member login must point at a person in the same family.
create function public.check_person_family() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.person_id is not null and not exists (
    select 1 from public.people where id = new.person_id and family_id = new.family_id) then
    raise exception 'That person is not in this family.' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger family_members_person_family
  before insert or update on public.family_members
  for each row execute function public.check_person_family();
create trigger invites_person_family
  before insert or update on public.invites
  for each row execute function public.check_person_family();

-- ---------------------------------------------------------------- actions (RPC)

-- Starts a family with the caller as its first parent. Needs two-step sign-in.
-- One family per account, so a free trial can't be restarted by making new families.
create function public.create_family(family_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  fid uuid;
begin
  if auth.uid() is null then
    raise exception 'Please sign in.' using errcode = 'insufficient_privilege';
  end if;
  if not public.has_two_step() then
    raise exception 'Finish two-step sign-in first.' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.family_members where user_id = auth.uid()) then
    raise exception 'You already belong to a family.' using errcode = 'unique_violation';
  end if;
  insert into public.families (name, created_by) values (btrim(family_name), auth.uid())
    returning id into fid;
  insert into public.family_members (family_id, user_id, role) values (fid, auth.uid(), 'parent');
  return fid;
end $$;

-- A parent invites the second parent, or a login for one person.
-- Returns the secret for the email link; only its hash is kept.
create function public.create_invite(fid uuid, invite_email text, invite_role public.family_role, pid uuid default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  secret text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if not public.is_parent(fid) then
    raise exception 'Only a parent can invite.' using errcode = 'insufficient_privilege';
  end if;
  -- Replace any open invite for the same email, so old links stop working.
  delete from public.invites
    where family_id = fid and email = lower(btrim(invite_email)) and accepted_at is null;
  insert into public.invites (family_id, email, role, person_id, token_hash, invited_by)
    values (fid, lower(btrim(invite_email)), invite_role,
            case when invite_role = 'member' then pid end,
            encode(extensions.digest(secret, 'sha256'), 'hex'), auth.uid());
  return secret;
end $$;

-- The invited person, signed in with the invited email, accepts the invite.
create function public.accept_invite(secret text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invites;
begin
  if auth.uid() is null then
    raise exception 'Please sign in.' using errcode = 'insufficient_privilege';
  end if;
  select * into inv from public.invites
    where token_hash = encode(extensions.digest(secret, 'sha256'), 'hex')
    for update;
  if inv.id is null or inv.accepted_at is not null or inv.expires_at < now() then
    raise exception 'This invite link has expired or was already used.' using errcode = 'no_data_found';
  end if;
  if inv.email <> lower(coalesce(auth.jwt() ->> 'email', '')) then
    raise exception 'Sign in with the email address the invite was sent to.' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.family_members where user_id = auth.uid()) then
    raise exception 'You already belong to a family.' using errcode = 'unique_violation';
  end if;
  insert into public.family_members (family_id, user_id, role, person_id)
    values (inv.family_id, auth.uid(), inv.role, inv.person_id);
  update public.invites set accepted_at = now() where id = inv.id;
  return inv.family_id;
end $$;

-- ---------------------------------------------------------------- row-level security

alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.people enable row level security;
alter table public.family_members enable row level security;
alter table public.invites enable row level security;

-- Signed-out visitors get nothing. Signed-in users get only what policies allow,
-- and only the columns granted here.
revoke all on public.profiles, public.families, public.people, public.family_members, public.invites from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy "see own and family profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_family(id));
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

grant select on public.families to authenticated;
grant update (name) on public.families to authenticated;
create policy "family members see their family" on public.families for select to authenticated
  using (public.is_in_family(id));
create policy "parents rename their family" on public.families for update to authenticated
  using (public.is_parent(id)) with check (public.is_parent(id));

grant select, insert, delete on public.people to authenticated;
grant update (name, relationship, birthday) on public.people to authenticated;
create policy "see people you may see" on public.people for select to authenticated
  using (public.can_see_person(id));
create policy "parents add people" on public.people for insert to authenticated
  with check (public.is_parent(family_id));
create policy "parents edit people" on public.people for update to authenticated
  using (public.is_parent(family_id)) with check (public.is_parent(family_id));
create policy "parents remove people" on public.people for delete to authenticated
  using (public.is_parent(family_id));

grant select, delete on public.family_members to authenticated;
create policy "parents see the family's logins, others see their own" on public.family_members for select to authenticated
  using (user_id = auth.uid() or public.is_parent(family_id));
create policy "parents remove a person's login" on public.family_members for delete to authenticated
  using (role = 'member' and public.is_parent(family_id));

grant select, delete on public.invites to authenticated;
create policy "parents see invites" on public.invites for select to authenticated
  using (public.is_parent(family_id));
create policy "parents cancel invites" on public.invites for delete to authenticated
  using (public.is_parent(family_id));

-- Helper functions and actions: callable only by signed-in users.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.has_two_step(), public.is_parent(uuid), public.is_in_family(uuid),
  public.can_see_person(uuid), public.shares_family(uuid), public.create_family(text),
  public.create_invite(uuid, text, public.family_role, uuid), public.accept_invite(text)
  to authenticated;
