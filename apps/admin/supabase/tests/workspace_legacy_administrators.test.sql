begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(10);

create temporary table legacy_fixture as
select gen_random_uuid() as workspace_id, gen_random_uuid() as active_id,
       gen_random_uuid() as revoked_id, gen_random_uuid() as editor_id;

insert into auth.users (id)
select active_id from legacy_fixture union all
select revoked_id from legacy_fixture union all
select editor_id from legacy_fixture;

insert into public.workspaces (id, name)
select workspace_id, 'Legacy role regression' from legacy_fixture;

insert into public.workspace_memberships (workspace_id, user_id, role, revoked_at)
select workspace_id, active_id, 'people_administrator'::public.eglise_role, null from legacy_fixture union all
select workspace_id, revoked_id, 'people_administrator'::public.eglise_role, now() from legacy_fixture union all
select workspace_id, editor_id, 'people_editor'::public.eglise_role, null from legacy_fixture;

insert into public.workspace_invites (workspace_id, email, role, token_hash, created_at, expires_at, accepted_at, revoked_at)
select workspace_id, status || '-' || workspace_id::text || '@example.invalid', 'people_administrator',
       status || '-' || workspace_id::text, now() - interval '2 days', expiry, accepted, revoked
from legacy_fixture cross join lateral (values
  ('pending', now() + interval '1 day', null::timestamptz, null::timestamptz),
  ('expired', now() - interval '1 day', null::timestamptz, null::timestamptz),
  ('accepted', now() + interval '1 day', now(), null::timestamptz),
  ('revoked', now() + interval '1 day', null::timestamptz, now())
) states(status, expiry, accepted, revoked);

select is((select role::text from public.workspace_memberships where user_id = (select active_id from legacy_fixture)), 'admin', 'Active legacy membership is normalized on insert');
select is((select role::text from public.workspace_memberships where user_id = (select revoked_id from legacy_fixture)), 'people_administrator', 'Inactive legacy membership retains its historical role');
select is((select role::text from public.workspace_memberships where user_id = (select editor_id from legacy_fixture)), 'people_editor', 'Other membership roles remain unchanged');
select is((select role::text from public.workspace_invites where workspace_id = (select workspace_id from legacy_fixture) and email like 'pending-%'), 'admin', 'Pending legacy invite is normalized on insert');
select is((select count(*)::integer from public.workspace_invites where workspace_id = (select workspace_id from legacy_fixture) and role = 'people_administrator'), 3, 'Expired, accepted, and revoked invitations retain historical roles');

update public.workspace_memberships set revoked_at = null where user_id = (select revoked_id from legacy_fixture);
select is((select role::text from public.workspace_memberships where user_id = (select revoked_id from legacy_fixture)), 'admin', 'Reactivated legacy membership is normalized');

update public.workspace_invites set expires_at = now() + interval '1 day' where workspace_id = (select workspace_id from legacy_fixture) and email like 'expired-%';
select is((select role::text from public.workspace_invites where workspace_id = (select workspace_id from legacy_fixture) and email like 'expired-%'), 'admin', 'Reactivated legacy invitation is normalized');
select is((select count(*)::integer from public.workspace_invites where workspace_id = (select workspace_id from legacy_fixture) and role = 'people_administrator'), 2, 'Accepted and revoked invitations remain unchanged');

select ok(not has_function_privilege('authenticated', 'public.canonicalize_effective_workspace_role()', 'execute') and not has_function_privilege('anon', 'public.canonicalize_effective_workspace_role()', 'execute') and not has_function_privilege('service_role', 'public.canonicalize_effective_workspace_role()', 'execute'), 'Trigger function is not exposed as an RPC');
select is((select count(*)::integer from pg_trigger where tgname = 'canonicalize_effective_workspace_role' and not tgisinternal and tgrelid in ('public.workspace_memberships'::regclass, 'public.workspace_invites'::regclass)), 2, 'Write guards are scoped to memberships and invites');

select * from finish();
rollback;
