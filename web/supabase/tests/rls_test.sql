-- Security tests for the foundation schema. Each block fails loudly if a rule breaks.
\set ON_ERROR_STOP on

-- Test accounts
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'mom@example.com', '{"display_name":"Mom"}'),
  ('00000000-0000-0000-0000-00000000000b', 'dad@example.com', '{"display_name":"Dad"}'),
  ('00000000-0000-0000-0000-00000000000c', 'kid@example.com', '{"display_name":"Kid"}'),
  ('00000000-0000-0000-0000-00000000000d', 'stranger@example.com', '{"display_name":"Stranger"}');

create function pg_temp.act_as(uid text, aal text, email text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'aal', aal, 'email', email, 'role', 'authenticated')::text, false);
$$;
create table pg_temp.ids (k text primary key, v text);
grant all on pg_temp.ids to public;

-- 1. Profile is created on sign-up.
do $$ begin
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 'Mom', 'profile not created';
end $$;

set role authenticated;

-- 2. Without two-step sign-in, a parent cannot create a family.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal1', 'mom@example.com');
do $$ begin
  perform public.create_family('Hansen');
  raise exception 'FAIL: family created without two-step';
exception when insufficient_privilege then null;
end $$;

-- 3. With two-step, Mom creates a family and adds two people.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal2', 'mom@example.com');
insert into pg_temp.ids values ('fam', public.create_family('Hansen'));
insert into public.people (family_id, name) select v::uuid, 'Ava' from pg_temp.ids where k = 'fam';
insert into public.people (family_id, name, relationship) select v::uuid, 'Grandma', 'grandparent' from pg_temp.ids where k = 'fam';
insert into pg_temp.ids select 'ava', id::text from public.people where name = 'Ava';
do $$ begin
  assert (select count(*) from public.people) = 2, 'mom should see 2 people';
end $$;

-- 4. Mom cannot make a second family.
do $$ begin
  perform public.create_family('Second');
  raise exception 'FAIL: second family';
exception when unique_violation then null;
end $$;

-- 5. Mom cannot change billing columns from the browser.
do $$ begin
  update public.families set subscription_status = 'active';
  raise exception 'FAIL: billing column writable';
exception when insufficient_privilege then null;
end $$;

-- 6. Same Mom without two-step sees nothing.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal1', 'mom@example.com');
do $$ begin
  assert (select count(*) from public.people) = 0, 'aal1 parent should see no people';
  assert (select count(*) from public.families) = 0, 'aal1 parent should see no family';
end $$;
do $$ begin
  insert into public.people (family_id, name) values ((select v::uuid from pg_temp.ids where k = 'fam'), 'Sneaky');
  raise exception 'FAIL: aal1 parent added a person';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform public.create_invite((select v::uuid from pg_temp.ids where k = 'fam'), 'z@example.com', 'parent');
  raise exception 'FAIL: aal1 parent invited';
exception when insufficient_privilege then null;
end $$;

-- 7. Invites: Mom invites Dad (parent) and a login for Ava.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal2', 'mom@example.com');
insert into pg_temp.ids select 'dad_link', public.create_invite(v::uuid, 'Dad@Example.com ', 'parent') from pg_temp.ids where k = 'fam';
insert into pg_temp.ids select 'kid_link', public.create_invite(f.v::uuid, 'kid@example.com', 'member', a.v::uuid)
  from pg_temp.ids f, pg_temp.ids a where f.k = 'fam' and a.k = 'ava';

-- 8. A stranger cannot use Dad's link, and cannot invite into Mom's family.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d', 'aal2', 'stranger@example.com');
do $$ begin
  perform public.accept_invite((select v from pg_temp.ids where k = 'dad_link'));
  raise exception 'FAIL: stranger accepted invite';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform public.create_invite((select v::uuid from pg_temp.ids where k = 'fam'), 'x@example.com', 'parent');
  raise exception 'FAIL: stranger invited';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  assert (select count(*) from public.people) = 0, 'stranger sees people';
  assert (select count(*) from public.families) = 0, 'stranger sees family';
  assert (select count(*) from public.profiles) = 1, 'stranger sees other profiles';
end $$;
-- A stranger cannot insert a person into Mom's family.
do $$ begin
  insert into public.people (family_id, name) values ((select v::uuid from pg_temp.ids where k = 'fam'), 'Intruder');
  raise exception 'FAIL: stranger inserted person';
exception when insufficient_privilege then null;
end $$;

-- 9. Dad accepts; with two-step he sees everything, and Mom's name.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'aal2', 'dad@example.com');
select public.accept_invite((select v from pg_temp.ids where k = 'dad_link'));
do $$ begin
  assert (select count(*) from public.people) = 2, 'dad should see 2 people';
  assert (select count(*) from public.profiles) = 2, 'dad should see both parents';
end $$;
-- The link only works once.
do $$ begin
  perform public.accept_invite((select v from pg_temp.ids where k = 'dad_link'));
  raise exception 'FAIL: invite reused';
exception when no_data_found then null;
end $$;

-- 10. Ava's login (no two-step needed) sees only her own page.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'aal1', 'kid@example.com');
select public.accept_invite((select v from pg_temp.ids where k = 'kid_link'));
do $$ begin
  assert (select count(*) from public.people) = 1, 'kid should see only herself';
  assert (select name from public.people) = 'Ava', 'kid sees wrong person';
  assert (select count(*) from public.families) = 1, 'kid should see family name';
  assert (select count(*) from public.family_members) = 1, 'kid should see only own login';
  assert (select count(*) from public.invites) = 0, 'kid should not see invites';
end $$;
-- Ava cannot edit or delete people, or rename the family.
update public.people set name = 'Changed';
delete from public.people;
update public.families set name = 'Changed';
do $$ begin
  perform public.create_invite((select v::uuid from pg_temp.ids where k = 'fam'), 'y@example.com', 'parent');
  raise exception 'FAIL: kid invited';
exception when insufficient_privilege then null;
end $$;

-- 11. Back as Mom: nothing the kid tried changed. A third parent is refused.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal2', 'mom@example.com');
do $$ begin
  assert (select count(*) from public.people where name = 'Changed') = 0, 'kid edited a person';
  assert (select count(*) from public.people) = 2, 'kid deleted a person';
  assert (select name from public.families) = 'Hansen', 'kid renamed family';
  assert (select count(*) from public.family_members) = 3, 'mom should see 3 logins';
end $$;
reset role;
do $$ begin
  insert into public.family_members (family_id, user_id, role)
    values ((select v::uuid from pg_temp.ids where k = 'fam'), '00000000-0000-0000-0000-00000000000d', 'parent');
  raise exception 'FAIL: third parent';
exception when check_violation then null;
end $$;

-- 12. Signed-out visitors can read nothing.
set role anon;
select set_config('request.jwt.claims', '', false);
do $$ begin
  perform 1 from public.people;
  raise exception 'FAIL: anon read people';
exception when insufficient_privilege then null;
end $$;
reset role;

\echo 'All security tests passed.'
