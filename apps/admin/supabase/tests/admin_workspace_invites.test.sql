begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create temporary table invite_context as
select gen_random_uuid() workspace_id, gen_random_uuid() admin_id, gen_random_uuid() other_id;
insert into auth.users (id, email)
select admin_id, admin_id::text || '@example.invalid' from invite_context
union all select other_id, other_id::text || '@example.invalid' from invite_context;
insert into public.workspaces (id, name) select workspace_id, 'Admin invites' from invite_context;
insert into public.workspace_memberships (workspace_id, user_id, role)
select workspace_id, admin_id, 'people_administrator'::public.eglise_role from invite_context
union all select workspace_id, other_id, 'facilitator'::public.eglise_role from invite_context;
insert into public.workspace_invites (workspace_id, email, role, token_hash, created_at, expires_at)
select workspace_id, 'expired@example.invalid', 'facilitator'::public.eglise_role, gen_random_uuid()::text, now() - interval '2 days', now() - interval '1 day' from invite_context
union all select workspace_id, 'protected@example.invalid', 'owner'::public.eglise_role, gen_random_uuid()::text, now() - interval '2 days', now() - interval '1 day' from invite_context;
grant select on invite_context to authenticated;
select plan(13);
select set_config('request.jwt.claim.sub', admin_id::text, true) from invite_context;
set local role authenticated;
select lives_ok($$select public.create_workspace_invite(workspace_id, 'new@example.invalid', 'admin') from invite_context$$, 'Legacy Admin can invite an Admin');
select lives_ok($$select public.create_workspace_invite(workspace_id, 'expired@example.invalid', 'school_facilitator') from invite_context$$, 'Admin can replace an expired invitation');
select throws_ok($$select public.create_workspace_invite(workspace_id, 'new@example.invalid', 'facilitator') from invite_context$$, '23505', 'This email address already has a pending invitation.', 'Pending invitation cannot be replaced');
select throws_ok($$select public.create_workspace_invite(workspace_id, 'protected@example.invalid', 'admin') from invite_context$$, '42501', 'The workspace Owner invitation cannot be replaced here.', 'Expired Owner invitation is protected');
select throws_ok($$select public.create_workspace_invite(workspace_id, 'new-owner@example.invalid', 'owner') from invite_context$$, '22023', 'Choose a valid workspace role.', 'Admin cannot invite an Owner');
select throws_ok($$select public.create_workspace_invite(workspace_id, other_id::text || '@example.invalid', 'admin') from invite_context$$, '23505', 'This email address already has active access in this workspace.', 'Active membership cannot be replaced');
select throws_ok($$select public.get_workspace_access(workspace_id, '', 'all', 'all') from invite_context$$, '42501', 'Only a workspace Owner can view workspace access.', 'Admin cannot list access');
select throws_ok($$select public.change_workspace_member_role(workspace_id, other_id, 'admin') from invite_context$$, '42501', 'Only the workspace owner can manage access.', 'Admin cannot change roles');
select set_config('request.jwt.claim.sub', other_id::text, true) from invite_context;
select throws_ok($$select public.create_workspace_invite(workspace_id, 'another@example.invalid', 'admin') from invite_context$$, '42501', 'Only an Owner or Admin can invite people.', 'Facilitator cannot invite');
reset role;

-- The Owner retains the existing ability to reissue a pending invitation.
insert into auth.users (id, email) select workspace_id, workspace_id::text || '@example.invalid' from invite_context;
insert into public.workspace_memberships (workspace_id, user_id, role)
select workspace_id, workspace_id, 'owner' from invite_context;
select set_config('request.jwt.claim.sub', workspace_id::text, true) from invite_context;
set local role authenticated;
select lives_ok($$select public.create_workspace_invite(workspace_id, 'new@example.invalid', 'facilitator') from invite_context$$,
  'Owner can reissue a pending invitation');

select set_config('request.jwt.claim.sub', admin_id::text, true) from invite_context;
select lives_ok($$select public.create_workspace_invite(workspace_id, 'new-facilitator@example.invalid', 'facilitator') from invite_context$$,
  'Admin can invite a facilitator');
select throws_ok($$select public.create_workspace_invite(gen_random_uuid(), 'foreign@example.invalid', 'admin')$$,
  '42501', 'Only an Owner or Admin can invite people.', 'Admin cannot invite outside their workspace');

reset role;
update public.workspace_memberships m set revoked_at = now(), revoked_by = c.workspace_id
from invite_context c where m.workspace_id = c.workspace_id and m.user_id = c.admin_id;
set local role authenticated;
select throws_ok($$select public.create_workspace_invite(workspace_id, 'revoked@example.invalid', 'admin') from invite_context$$,
  '42501', 'Only an Owner or Admin can invite people.', 'Revoked Admin cannot invite');

select * from finish();
rollback;
