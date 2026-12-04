begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create temporary table people_role_fixture as
select gen_random_uuid() workspace_id, gen_random_uuid() facilitator_id, gen_random_uuid() admin_id,
  gen_random_uuid() person_id;

insert into auth.users (id)
select facilitator_id from people_role_fixture union all select admin_id from people_role_fixture;
insert into public.workspaces (id, name) select workspace_id, 'Role projection regression' from people_role_fixture;
insert into public.workspace_memberships (workspace_id, user_id, role)
select workspace_id, facilitator_id, 'facilitator'::public.eglise_role from people_role_fixture
union all select workspace_id, admin_id, 'admin'::public.eglise_role from people_role_fixture;
insert into public.workspace_people (workspace_id, person_id, person)
select workspace_id, person_id::text, jsonb_build_object('id', person_id::text, 'name', 'Test',
  'phone', '123', 'kind', 'visitor', 'recordState', 'active', 'neighbourhood', 'Private',
  'journey', jsonb_build_array('secret'), 'membership', jsonb_build_object('secret', true),
  'recordHistory', jsonb_build_array('private')) from people_role_fixture;

grant select on people_role_fixture to authenticated, service_role;
select plan(9);
select set_config('request.jwt.claim.sub', facilitator_id::text, true) from people_role_fixture;
set local role authenticated;
select is((select public.read_workspace_people(workspace_id)#>>'{people,0,neighbourhood}' from people_role_fixture), '', 'Facilitator cannot read neighbourhood');
select is((select public.read_workspace_people(workspace_id)#>'{people,0,journey}' from people_role_fixture), '[]'::jsonb, 'Facilitator cannot read journey');
select is((select public.read_workspace_people(workspace_id)#>'{people,0,membership,history}' from people_role_fixture), '[]'::jsonb, 'Facilitator cannot read membership history');
select throws_ok($$select public.create_workspace_person(workspace_id, facilitator_id, 0, '{}'::jsonb) from people_role_fixture$$, '42501', null, 'Authenticated users cannot execute service-only create');
reset role;
set local role service_role;
select throws_ok($$select public.save_workspace_people(workspace_id, facilitator_id, 0, '[]'::jsonb, 'edit') from people_role_fixture$$, '42501', 'You do not have permission to change people.', 'Facilitator cannot save full People');
select throws_ok($$select public.create_workspace_person(workspace_id, facilitator_id, 0, '{}'::jsonb) from people_role_fixture$$, '22023', 'Invalid person record.', 'Malformed create is rejected');
select lives_ok($$select public.create_workspace_person(workspace_id, facilitator_id, 0, jsonb_build_object(
  'id', gen_random_uuid()::text, 'name', 'Created', 'phone', '123', 'kind', 'visitor', 'neighbourhood', '',
  'journey', jsonb_build_array(jsonb_build_object('stage', 'visitor', 'recordedOn', '2026-12-04', 'note', '')),
  'membership', jsonb_build_object('recognised', false, 'assimilationCompletedOn', '', 'evidence', '', 'recognisedOn', '', 'correctionNote', '', 'history', '[]'::jsonb),
  'recordState', 'active', 'recordHistory', jsonb_build_array(jsonb_build_object('action', 'created', 'recordedOn', '2026-12-04', 'note', 'Person record created.')))) from people_role_fixture$$, 'Facilitator can create canonical person');
reset role;
select set_config('request.jwt.claim.sub', admin_id::text, true) from people_role_fixture;
set local role authenticated;
select ok((select public.read_workspace_people(workspace_id)::text like '%Private%' from people_role_fixture), 'Admin can read full People records');
select lives_ok($$select public.read_workspace_study(workspace_id) from people_role_fixture$$, 'Admin can read study');
select * from finish();
rollback;
