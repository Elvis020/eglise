begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create temporary table invite_role_workspace as
select gen_random_uuid() as workspace_id, gen_random_uuid() as owner_id;

create temporary table invite_role_cases as
select role_name, gen_random_uuid() as user_id, gen_random_uuid() as invite_id,
  gen_random_uuid()::text || '@example.invalid' as email
from (values ('admin'), ('facilitator'), ('school_facilitator'), ('people_viewer')) roles(role_name);

insert into auth.users (id, email)
select owner_id, owner_id::text || '@example.invalid' from invite_role_workspace
union all select user_id, email from invite_role_cases;
insert into public.workspaces (id, name)
select workspace_id, 'Invite role regression' from invite_role_workspace;
insert into public.workspace_memberships (workspace_id, user_id, role)
select workspace_id, owner_id, 'owner' from invite_role_workspace;

-- This represents an invitation issued before the new role policy was deployed.
insert into public.workspace_invites (id, workspace_id, email, role, token_hash, expires_at)
select c.invite_id, w.workspace_id, c.email, 'people_viewer', c.invite_id::text, now() + interval '1 day'
from invite_role_cases c cross join invite_role_workspace w where c.role_name = 'people_viewer';

grant select, update on invite_role_cases to authenticated;
grant select on invite_role_workspace to authenticated, service_role;
grant select on invite_role_cases to service_role;
select plan(16);

select set_config('request.jwt.claim.sub', owner_id::text, true) from invite_role_workspace;
set local role authenticated;

select lives_ok($$update invite_role_cases c set invite_id = public.create_workspace_invite(w.workspace_id, c.email, c.role_name::public.eglise_role)
  from invite_role_workspace w where c.role_name in ('admin', 'facilitator', 'school_facilitator')$$,
  'Owner creates invitations for all three new roles');
select is((select (public.get_workspace_access(workspace_id, '', 'pending', 'admin')->>'total')::integer from invite_role_workspace), 1, 'Admin pending filter matches');
select is((select (public.get_workspace_access(workspace_id, '', 'pending', 'facilitator')->>'total')::integer from invite_role_workspace), 1, 'Facilitator pending filter matches');
select is((select (public.get_workspace_access(workspace_id, '', 'pending', 'school_facilitator')->>'total')::integer from invite_role_workspace), 1, 'School facilitator pending filter matches');
select is((select (public.get_workspace_access(workspace_id, '', 'pending', 'people_viewer')->>'total')::integer from invite_role_workspace), 1, 'Legacy pending role remains filterable');
select throws_ok($$select public.create_workspace_invite(workspace_id, 'owner-attempt@example.invalid', 'owner') from invite_role_workspace$$,
  '22023', 'Choose a valid workspace role.', 'Owner cannot be assigned through invitations');
select throws_ok($$select public.create_workspace_invite(workspace_id, 'legacy-attempt@example.invalid', 'people_viewer') from invite_role_workspace$$,
  '22023', 'Choose a valid workspace role.', 'Legacy roles cannot be newly assigned');
select throws_ok($$select public.change_workspace_invite_role(w.workspace_id, c.invite_id, 'owner')
  from invite_role_workspace w cross join invite_role_cases c where c.role_name = 'admin'$$,
  '22023', 'Choose a valid workspace role.', 'Owner cannot be assigned to a pending invite');
select lives_ok($$select public.change_workspace_invite_role(w.workspace_id, c.invite_id, 'school_facilitator')
  from invite_role_workspace w cross join invite_role_cases c where c.role_name = 'facilitator'$$,
  'Owner can reassign a pending invite');
select lives_ok($$select public.change_workspace_invite_role(w.workspace_id, c.invite_id, 'facilitator')
  from invite_role_workspace w cross join invite_role_cases c where c.role_name = 'facilitator'$$,
  'Owner can restore pending invite role before claim');

reset role;
set local role service_role;
select results_eq($$select public.claim_google_workspace_invite(user_id, email, 'Invitee')->>'role' from invite_role_cases order by role_name$$,
  $$select role_name from invite_role_cases order by role_name$$,
  'Google claim returns each new role and the existing legacy role unchanged');
reset role;

select results_eq($$select m.role::text from public.workspace_memberships m join invite_role_cases c on c.user_id = m.user_id order by c.role_name$$,
  $$select role_name from invite_role_cases order by role_name$$,
  'Claimed membership stores the exact invited role');

set local role authenticated;
select throws_ok($$select public.change_workspace_member_role(w.workspace_id, c.user_id, 'owner')
  from invite_role_workspace w cross join invite_role_cases c where c.role_name = 'admin'$$,
  '22023', 'Choose a valid workspace role.', 'Owner cannot be assigned to an active member');
select lives_ok($$select public.change_workspace_member_role(w.workspace_id, c.user_id, 'school_facilitator')
  from invite_role_workspace w cross join invite_role_cases c where c.role_name = 'admin'$$,
  'Owner can reassign an active member');
select is((select (public.get_workspace_access(workspace_id, '', 'active', 'school_facilitator')->>'total')::integer from invite_role_workspace), 2, 'Active role filter reflects reassignment');
select is((select (public.get_workspace_access(workspace_id, '', 'active', 'people_viewer')->>'total')::integer from invite_role_workspace), 1, 'Legacy active role remains filterable');

select * from finish();
rollback;
