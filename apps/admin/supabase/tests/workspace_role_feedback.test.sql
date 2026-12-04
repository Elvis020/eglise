begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create temporary table feedback_role_fixture as
select gen_random_uuid() as workspace_id, gen_random_uuid() as owner_id,
       gen_random_uuid() as admin_id, gen_random_uuid() as facilitator_id,
       gen_random_uuid() as school_id, gen_random_uuid() as facilitator_feedback_id,
       gen_random_uuid() as school_feedback_id, gen_random_uuid() as admin_feedback_id;

insert into auth.users (id)
select owner_id from feedback_role_fixture union all
select admin_id from feedback_role_fixture union all
select facilitator_id from feedback_role_fixture union all
select school_id from feedback_role_fixture;

insert into public.workspaces (id, name)
select workspace_id, 'Feedback role regression' from feedback_role_fixture;

insert into public.workspace_memberships (workspace_id, user_id, role)
select workspace_id, owner_id, 'owner'::public.eglise_role from feedback_role_fixture union all
select workspace_id, admin_id, 'admin'::public.eglise_role from feedback_role_fixture union all
select workspace_id, facilitator_id, 'facilitator'::public.eglise_role from feedback_role_fixture union all
select workspace_id, school_id, 'school_facilitator'::public.eglise_role from feedback_role_fixture;

insert into public.workspace_feedback (id, workspace_id, feedback_type, source, subject, body, author_user_id, author_role)
select facilitator_feedback_id, workspace_id, 'comment', 'general', 'Facilitator lane', 'Message', owner_id, 'facilitator' from feedback_role_fixture union all
select school_feedback_id, workspace_id, 'comment', 'general', 'School lane', 'Message', owner_id, 'school_facilitator' from feedback_role_fixture union all
select admin_feedback_id, workspace_id, 'comment', 'general', 'Admin lane', 'Message', owner_id, 'admin' from feedback_role_fixture;

grant select on feedback_role_fixture to authenticated;
select plan(22);

select set_config('request.jwt.claim.sub', facilitator_id::text, true) from feedback_role_fixture;
set local role authenticated;

select lives_ok($$select public.create_workspace_feedback(workspace_id, 'comment', 'general', 'Spoof attempt', 'Message', gen_random_uuid(), 'admin') from feedback_role_fixture$$,
  'Facilitator can create feedback while supplying a different role');
select is((select public.list_workspace_feedback(workspace_id)->>'total' from feedback_role_fixture), '2',
  'Omitting viewer role shows only the assigned facilitator lane');
select is((select public.list_workspace_feedback(workspace_id, 'open', 10, 1, 'admin')->>'total' from feedback_role_fixture), '2',
  'A mismatched admin viewer cannot expand the facilitator lane');
select is((select public.list_workspace_feedback(workspace_id, 'open', 10, 1, 'school_facilitator')->>'total' from feedback_role_fixture), '2',
  'A mismatched school viewer cannot switch the facilitator lane');
select is((select public.list_workspace_feedback(workspace_id, 'open', 10, 1, 'admin')#>>'{items,0,authorRole}' from feedback_role_fixture), 'facilitator',
  'Created feedback cannot spoof its author role');
select lives_ok($$select public.get_workspace_feedback(workspace_id, facilitator_feedback_id) from feedback_role_fixture$$,
  'Facilitator can read its assigned lane');
select throws_ok($$select public.get_workspace_feedback(workspace_id, school_feedback_id) from feedback_role_fixture$$,
  'P0002', 'Feedback was not found.', 'Facilitator cannot get a school thread');
select throws_ok($$select public.reply_to_workspace_feedback(workspace_id, school_feedback_id, 'Reply', gen_random_uuid()) from feedback_role_fixture$$,
  'P0002', 'Feedback was not found.', 'Facilitator cannot reply to a school thread');
select throws_ok($$select public.mark_workspace_feedback_read(workspace_id, school_feedback_id, 1) from feedback_role_fixture$$,
  'P0002', 'Feedback was not found.', 'Facilitator cannot mark a school thread read');
select is((select public.count_unread_workspace_feedback(workspace_id) from feedback_role_fixture), 1::bigint,
  'Facilitator unread count excludes other lanes and own feedback');

reset role;
select set_config('request.jwt.claim.sub', school_id::text, true) from feedback_role_fixture;
set local role authenticated;

select is((select public.list_workspace_feedback(workspace_id)->>'total' from feedback_role_fixture), '1',
  'Omitting viewer role shows only the assigned school lane');
select is((select public.list_workspace_feedback(workspace_id, 'open', 10, 1, 'admin')->>'total' from feedback_role_fixture), '1',
  'A mismatched admin viewer cannot expand the school lane');
select lives_ok($$select public.get_workspace_feedback(workspace_id, school_feedback_id) from feedback_role_fixture$$,
  'School facilitator can read its assigned lane');
select throws_ok($$select public.get_workspace_feedback(workspace_id, facilitator_feedback_id) from feedback_role_fixture$$,
  'P0002', 'Feedback was not found.', 'School facilitator cannot get a facilitator thread');
select throws_ok($$select public.reply_to_workspace_feedback(workspace_id, facilitator_feedback_id, 'Reply', gen_random_uuid()) from feedback_role_fixture$$,
  'P0002', 'Feedback was not found.', 'School facilitator cannot reply to a facilitator thread');
select throws_ok($$select public.mark_workspace_feedback_read(workspace_id, facilitator_feedback_id, 1) from feedback_role_fixture$$,
  'P0002', 'Feedback was not found.', 'School facilitator cannot mark a facilitator thread read');
select is((select public.count_unread_workspace_feedback(workspace_id) from feedback_role_fixture), 1::bigint,
  'School facilitator unread count excludes other lanes');

reset role;
select set_config('request.jwt.claim.sub', admin_id::text, true) from feedback_role_fixture;
set local role authenticated;

select is((select public.list_workspace_feedback(workspace_id, 'open', 10, 1, 'facilitator')->>'total' from feedback_role_fixture), '4',
  'Admin membership permits all lanes despite a mismatched viewer');
select lives_ok($$select public.get_workspace_feedback(workspace_id, school_feedback_id) from feedback_role_fixture$$,
  'Admin can read another lane');
select lives_ok($$select public.reply_to_workspace_feedback(workspace_id, school_feedback_id, 'Admin reply', gen_random_uuid()) from feedback_role_fixture$$,
  'Admin can reply in another lane');

reset role;
select set_config('request.jwt.claim.sub', owner_id::text, true) from feedback_role_fixture;
set local role authenticated;

select is((select public.list_workspace_feedback(workspace_id)->>'total' from feedback_role_fixture), '4',
  'Owner without preview role retains all-lane visibility');
select is((select public.list_workspace_feedback(workspace_id, 'open', 10, 1, 'school_facilitator')->>'total' from feedback_role_fixture), '1',
  'Owner can still preview the school facilitator lane');

select * from finish();
rollback;
