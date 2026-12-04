begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create temporary table resource_fixture as
select gen_random_uuid() as workspace_id, gen_random_uuid() as owner_id,
  gen_random_uuid() as admin_id, gen_random_uuid() as facilitator_id,
  gen_random_uuid() as school_facilitator_id, gen_random_uuid() as other_workspace_id;

insert into auth.users (id)
select unnest(array[owner_id, admin_id, facilitator_id, school_facilitator_id]) from resource_fixture;

insert into public.workspaces (id, name)
select workspace_id, 'Resource upload test' from resource_fixture
union all select other_workspace_id, 'Other resource workspace' from resource_fixture;

insert into public.workspace_memberships (workspace_id, user_id, role)
select workspace_id, member.user_id, member.role::public.eglise_role
from resource_fixture, lateral (values
  (owner_id, 'owner'), (admin_id, 'admin'), (facilitator_id, 'facilitator'),
  (school_facilitator_id, 'school_facilitator')
) as member(user_id, role);

grant select on resource_fixture to authenticated;
select plan(10);

select set_config('request.jwt.claim.sub', owner_id::text, true) from resource_fixture;
set local role authenticated;
select lives_ok($$
  insert into storage.objects (bucket_id, name)
  select 'role-resources', workspace_id || '/' || audience || '/owner-file'
  from resource_fixture, (values ('facilitator'), ('school_facilitator')) as target(audience)
$$, 'An active Owner can upload for both facilitator groups');
select throws_ok($$
  insert into storage.objects (bucket_id, name)
  select 'role-resources', other_workspace_id || '/facilitator/foreign-file' from resource_fixture
$$, '42501', null, 'Owner upload is scoped to their own workspace');
select throws_ok($$
  insert into storage.objects (bucket_id, name)
  select 'role-resources', workspace_id || '/owner/invalid-audience' from resource_fixture
$$, '42501', null, 'Owner can only target a facilitator audience');

select set_config('request.jwt.claim.sub', admin_id::text, true) from resource_fixture;
select lives_ok($$
  insert into storage.objects (bucket_id, name)
  select 'role-resources', workspace_id || '/school_facilitator/admin-file' from resource_fixture
$$, 'An active Admin can still upload');

select set_config('request.jwt.claim.sub', facilitator_id::text, true) from resource_fixture;
select is((select count(*) from storage.objects, resource_fixture where bucket_id = 'role-resources'
  and name like workspace_id || '/%'), 1::bigint, 'Facilitator sees their one shared file');
select throws_ok($$
  insert into storage.objects (bucket_id, name)
  select 'role-resources', workspace_id || '/facilitator/forbidden-file' from resource_fixture
$$, '42501', null, 'Facilitator cannot upload');

select set_config('request.jwt.claim.sub', school_facilitator_id::text, true) from resource_fixture;
select is((select count(*) from storage.objects, resource_fixture where bucket_id = 'role-resources'
  and name like workspace_id || '/%'), 2::bigint, 'School facilitator sees both files for their group');
select throws_ok($$
  insert into storage.objects (bucket_id, name)
  select 'role-resources', workspace_id || '/school_facilitator/forbidden-file' from resource_fixture
$$, '42501', null, 'School facilitator cannot upload');

reset role;
update public.workspace_memberships m set revoked_at = now() from resource_fixture f
where m.user_id = f.owner_id and m.workspace_id = f.workspace_id;
select set_config('request.jwt.claim.sub', owner_id::text, true) from resource_fixture;
set local role authenticated;
select throws_ok($$
  insert into storage.objects (bucket_id, name)
  select 'role-resources', workspace_id || '/facilitator/revoked-file' from resource_fixture
$$, '42501', null, 'A revoked Owner cannot upload');
select is((select count(*) from storage.objects, resource_fixture where bucket_id = 'role-resources'
  and name like workspace_id || '/%'), 0::bigint, 'A revoked Owner cannot list the files');

select * from finish();
rollback;
