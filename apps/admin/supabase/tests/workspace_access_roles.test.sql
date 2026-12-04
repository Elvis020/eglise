begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create temporary table access_fixture as
select gen_random_uuid() as workspace_id, gen_random_uuid() as owner_id,
       gen_random_uuid() as member_id, gen_random_uuid() as invite_id;

insert into auth.users (id)
select owner_id from access_fixture union all select member_id from access_fixture;

insert into public.workspaces (id, name)
select workspace_id, 'Workspace access regression' from access_fixture;

insert into public.workspace_memberships (workspace_id, user_id, role)
select workspace_id, owner_id, 'owner'::public.eglise_role from access_fixture
union all
select workspace_id, member_id, 'people_viewer'::public.eglise_role from access_fixture;

insert into public.workspace_invites (id, workspace_id, email, role, token_hash, expires_at)
select invite_id, workspace_id, invite_id::text || '@example.invalid', 'people_viewer',
       invite_id::text, now() + interval '1 day'
from access_fixture;

grant select on access_fixture to authenticated;
select set_config('request.jwt.claim.sub', owner_id::text, true) from access_fixture;
set local role authenticated;

select plan(11);

select lives_ok(
  $$select public.change_workspace_member_role(workspace_id, member_id, 'admin') from access_fixture$$,
  'Owner can change a member role'
);

select lives_ok(
  $$select public.change_workspace_member_role(workspace_id, member_id, 'admin') from access_fixture$$,
  'Repeating the member role change succeeds'
);

select lives_ok(
  $$select public.change_workspace_invite_role(workspace_id, invite_id, 'facilitator') from access_fixture$$,
  'Owner can change a pending invitation role'
);

select lives_ok(
  $$select public.change_workspace_invite_role(workspace_id, invite_id, 'facilitator') from access_fixture$$,
  'Repeating the invitation role change succeeds'
);

select throws_ok(
  $$select public.change_workspace_member_role(workspace_id, owner_id, 'facilitator') from access_fixture$$,
  '42501', 'The workspace Owner’s access cannot be changed here.', 'Owner cannot be demoted'
);

select throws_ok(
  $$select public.revoke_workspace_member(workspace_id, owner_id) from access_fixture$$,
  '42501', 'The workspace Owner cannot be removed here.', 'Owner cannot be removed'
);

select lives_ok(
  $$select public.revoke_workspace_member(workspace_id, member_id) from access_fixture$$,
  'Owner can revoke a Admin'
);

select lives_ok(
  $$select public.revoke_workspace_invite(workspace_id, invite_id) from access_fixture$$,
  'Owner can revoke the pending invitation'
);

-- Inspect the stored results independently of read policies on members and invites.
reset role;

select ok(exists (
  select 1
  from public.workspace_memberships m join access_fixture f using (workspace_id)
  where m.user_id = f.member_id and m.role = 'admin'
    and m.revoked_at is not null and m.revoked_by = f.owner_id
), 'Member retains the new role and records the revoking Owner');

select ok(exists (
  select 1
  from public.workspace_invites i join access_fixture f using (workspace_id)
  where i.id = f.invite_id and i.role = 'facilitator'
    and i.accepted_at is null and i.revoked_at is not null and i.revoked_by = f.owner_id
), 'Pending invite retains the new role and records the revoking Owner');

select bag_eq(
  $$select action, actor_user_id, target_type, target_id, metadata
    from public.audit_events join access_fixture using (workspace_id)$$,
  $$select expected.*
    from access_fixture cross join lateral (values
      ('workspace_member_role_changed', owner_id, 'workspace_membership', member_id,
       '{"from":"people_viewer","to":"admin"}'::jsonb),
      ('workspace_invite_role_changed', owner_id, 'workspace_invite', invite_id,
       '{"from":"people_viewer","to":"facilitator"}'::jsonb),
      ('workspace_member_revoked', owner_id, 'workspace_membership', member_id,
       '{"role":"admin"}'::jsonb),
      ('workspace_invite_revoked', owner_id, 'workspace_invite', invite_id,
       '{"role":"facilitator"}'::jsonb)
    ) expected$$,
  'Each mutation audits the workspace role and Owner exactly once'
);

select * from finish();
rollback;
