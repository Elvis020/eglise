-- Eglise workspace roles for Supabase SQL Editor.
-- Prerequisite: all migrations before 202612040001 have been applied.
-- Run the entire file as the project database owner. The enum additions must
-- commit before the following migrations use the new values. Do not run this
-- inside an enclosing transaction. Stop on any error.
-- Manual SQL Editor execution does not update Supabase's migration ledger.

-- 202612040001_workspace_roles
begin;
alter type public.eglise_role add value if not exists 'admin';
alter type public.eglise_role add value if not exists 'facilitator';
alter type public.eglise_role add value if not exists 'school_facilitator';
commit;

-- 202612040002_workspace_role_capabilities
begin;

create or replace function public.create_workspace_invite(
  candidate_workspace_id uuid,
  invited_email text,
  invited_role public.eglise_role,
  invitation_expires_at timestamptz default null,
  invitation_token_hash text default null,
  invitation_token_ciphertext text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitation_id uuid;
  normalised_email text := lower(btrim(coalesce(invited_email, '')));
  effective_expires_at timestamptz := coalesce(invitation_expires_at, now() + interval '10 years');
  effective_token_hash text := coalesce(
    nullif(btrim(coalesce(invitation_token_hash, '')), ''),
    replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
  );
begin
  if not public.is_workspace_owner(candidate_workspace_id) then
    raise exception 'Only the workspace owner can manage access.' using errcode = '42501';
  end if;

  if invited_role is null or invited_role not in (
    'admin'::public.eglise_role,
    'facilitator'::public.eglise_role,
    'school_facilitator'::public.eglise_role
  ) then
    raise exception 'Choose a valid workspace role.' using errcode = '22023';
  end if;

  if normalised_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;

  if effective_expires_at <= now() then
    raise exception 'The invitation expiry must be in the future.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(candidate_workspace_id::text || ':' || normalised_email, 0)
  );

  if exists (
    select 1
    from public.workspace_memberships membership
    join auth.users account on account.id = membership.user_id
    where membership.workspace_id = candidate_workspace_id
      and membership.revoked_at is null
      and lower(btrim(coalesce(account.email, ''))) = normalised_email
  ) then
    raise exception 'This email address already has active access in this workspace.'
      using errcode = '23505';
  end if;

  if exists (select 1 from public.workspace_invites where workspace_id = candidate_workspace_id
    and email = normalised_email and role = 'owner' and accepted_at is null and revoked_at is null) then
    raise exception 'The workspace Owner invitation cannot be replaced here.' using errcode = '42501';
  end if;

  update public.workspace_invites
  set revoked_at = now(), revoked_by = (select auth.uid())
  where workspace_id = candidate_workspace_id
    and email = normalised_email
    and accepted_at is null
    and revoked_at is null;

  insert into public.workspace_invites (
    workspace_id,
    email,
    role,
    token_hash,
    token_ciphertext,
    expires_at,
    created_by
  )
  values (
    candidate_workspace_id,
    normalised_email,
    invited_role,
    effective_token_hash,
    null,
    effective_expires_at,
    (select auth.uid())
  )
  returning id into invitation_id;

  insert into public.audit_events (
    workspace_id,
    actor_user_id,
    action,
    target_type,
    target_id,
    metadata
  )
  values (
    candidate_workspace_id,
    (select auth.uid()),
    'workspace_invite_created',
    'workspace_invite',
    invitation_id,
    jsonb_build_object('role', invited_role)
  );

  return invitation_id;
end;
$$;

create or replace function public.change_workspace_member_role(
  candidate_workspace_id uuid,
  candidate_user_id uuid,
  next_role public.eglise_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_access_role public.eglise_role;
begin
  if not public.is_workspace_owner(candidate_workspace_id) then
    raise exception 'Only the workspace owner can manage access.' using errcode = '42501';
  end if;

  if next_role is null or next_role not in (
    'admin'::public.eglise_role,
    'facilitator'::public.eglise_role,
    'school_facilitator'::public.eglise_role
  ) then
    raise exception 'Choose a valid workspace role.' using errcode = '22023';
  end if;

  select role into previous_access_role
  from public.workspace_memberships
  where workspace_id = candidate_workspace_id
    and user_id = candidate_user_id
    and revoked_at is null
  for update;

  if not found then
    raise exception 'That workspace member no longer has access.' using errcode = 'P0002';
  end if;

  if previous_access_role = 'owner'::public.eglise_role then
    raise exception 'The workspace Owner’s access cannot be changed here.' using errcode = '42501';
  end if;

  if previous_access_role = next_role then
    return;
  end if;

  update public.workspace_memberships
  set role = next_role
  where workspace_id = candidate_workspace_id
    and user_id = candidate_user_id;

  insert into public.audit_events (
    workspace_id,
    actor_user_id,
    action,
    target_type,
    target_id,
    metadata
  )
  values (
    candidate_workspace_id,
    (select auth.uid()),
    'workspace_member_role_changed',
    'workspace_membership',
    candidate_user_id,
    jsonb_build_object('from', previous_access_role, 'to', next_role)
  );
end;
$$;

create or replace function public.change_workspace_invite_role(
  candidate_workspace_id uuid,
  candidate_invitation_id uuid,
  next_role public.eglise_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_access_role public.eglise_role;
begin
  if not public.is_workspace_owner(candidate_workspace_id) then
    raise exception 'Only the workspace owner can manage access.' using errcode = '42501';
  end if;

  if next_role is null or next_role not in (
    'admin'::public.eglise_role,
    'facilitator'::public.eglise_role,
    'school_facilitator'::public.eglise_role
  ) then
    raise exception 'Choose a valid workspace role.' using errcode = '22023';
  end if;

  select role into previous_access_role
  from public.workspace_invites
  where id = candidate_invitation_id
    and workspace_id = candidate_workspace_id
    and accepted_at is null
    and revoked_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'That invitation is no longer available.' using errcode = 'P0002';
  end if;

  if previous_access_role = 'owner'::public.eglise_role then
    raise exception 'The workspace Owner invitation cannot be changed here.' using errcode = '42501';
  end if;

  if previous_access_role = next_role then
    return;
  end if;

  update public.workspace_invites
  set role = next_role
  where id = candidate_invitation_id;

  insert into public.audit_events (
    workspace_id,
    actor_user_id,
    action,
    target_type,
    target_id,
    metadata
  )
  values (
    candidate_workspace_id,
    (select auth.uid()),
    'workspace_invite_role_changed',
    'workspace_invite',
    candidate_invitation_id,
    jsonb_build_object('from', previous_access_role, 'to', next_role)
  );
end;
$$;

create or replace function public.revoke_workspace_invite(
  candidate_workspace_id uuid,
  candidate_invitation_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitation_role public.eglise_role;
begin
  if not public.is_workspace_owner(candidate_workspace_id) then
    raise exception 'Only the workspace owner can manage access.' using errcode = '42501';
  end if;

  select role into invitation_role
  from public.workspace_invites
  where id = candidate_invitation_id
    and workspace_id = candidate_workspace_id
    and accepted_at is null
    and revoked_at is null
  for update;

  if not found then
    raise exception 'That invitation is no longer available.' using errcode = 'P0002';
  end if;

  if invitation_role = 'owner'::public.eglise_role then
    raise exception 'The workspace Owner invitation cannot be removed here.' using errcode = '42501';
  end if;

  update public.workspace_invites
  set revoked_at = now(), revoked_by = (select auth.uid())
  where id = candidate_invitation_id;

  insert into public.audit_events (
    workspace_id,
    actor_user_id,
    action,
    target_type,
    target_id,
    metadata
  )
  values (
    candidate_workspace_id,
    (select auth.uid()),
    'workspace_invite_revoked',
    'workspace_invite',
    candidate_invitation_id,
    jsonb_build_object('role', invitation_role)
  );
end;
$$;

create or replace function public.get_workspace_access(
  candidate_workspace_id uuid,
  query_text text default '',
  status_filter text default 'all',
  role_filter text default 'all',
  requested_page_size integer default 10,
  requested_page integer default 1
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  normalised_query text := left(lower(trim(coalesce(query_text, ''))), 120);
  normalised_status text := lower(trim(coalesce(status_filter, 'all')));
  normalised_role text := lower(trim(coalesce(role_filter, 'all')));
  page_size integer := least(greatest(coalesce(requested_page_size, 10), 1), 100);
  page_number integer := least(greatest(coalesce(requested_page, 1), 1), 100000);
  result jsonb;
begin
  if not public.is_workspace_owner(candidate_workspace_id) then
    raise exception 'Only a workspace Owner can view workspace access.'
      using errcode = '42501';
  end if;

  if normalised_status not in ('all', 'active', 'pending') then
    normalised_status := 'all';
  end if;

  if normalised_role not in ('all', 'owner', 'admin', 'facilitator', 'school_facilitator', 'people_administrator', 'people_editor', 'people_viewer') then
    normalised_role := 'all';
  end if;

  with access_entries as (
    select
      membership.user_id as entry_id,
      'active'::text as entry_status,
      coalesce(account.email, 'Email unavailable') as email,
      coalesce(profile.full_name, 'Workspace member') as full_name,
      membership.role::text as access_role,
      null::timestamptz as expires_at,
      membership.created_at,
      0 as status_order
    from public.workspace_memberships membership
    left join public.profiles profile on profile.id = membership.user_id
    join auth.users account on account.id = membership.user_id
    where membership.workspace_id = candidate_workspace_id
      and membership.revoked_at is null

    union all

    select
      invitation.id as entry_id,
      'pending'::text as entry_status,
      invitation.email,
      null::text as full_name,
      invitation.role::text as access_role,
      invitation.expires_at,
      invitation.created_at,
      1 as status_order
    from public.workspace_invites invitation
    where invitation.workspace_id = candidate_workspace_id
      and invitation.accepted_at is null
      and invitation.revoked_at is null
      and invitation.expires_at > now()
  ),
  filtered_entries as (
    select *
    from access_entries entry
    where (
      normalised_query = ''
      or lower(entry.email) like '%' || normalised_query || '%'
      or lower(coalesce(entry.full_name, '')) like '%' || normalised_query || '%'
    )
      and (normalised_status = 'all' or entry.entry_status = normalised_status)
      and (normalised_role = 'all' or entry.access_role = normalised_role)
  ),
  paged_entries as (
    select *
    from filtered_entries
    order by status_order, created_at desc, entry_id
    limit page_size
    offset (page_number - 1) * page_size
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered_entries),
    'rows', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'email', entry.email,
            'expiresAt', entry.expires_at,
            'fullName', entry.full_name,
            'id', entry.entry_id,
            'role', entry.access_role,
            'status', entry.entry_status
          )
          order by entry.status_order, entry.created_at desc, entry.entry_id
        )
        from paged_entries entry
      ),
      '[]'::jsonb
    )
  )
  into result;

  return result;
end;
$$;

create or replace function public.assert_workspace_capability(candidate_workspace_id uuid, actor_user_id uuid, requested_capability text)
returns public.eglise_role language plpgsql security definer set search_path = '' as $$
declare active_role public.eglise_role;
begin
  if candidate_workspace_id is null or actor_user_id is null or requested_capability is null then
    raise exception 'Invalid workspace capability request.' using errcode = '22023';
  end if;

  select role into active_role from public.workspace_memberships
  where workspace_id = candidate_workspace_id and user_id = actor_user_id and revoked_at is null
  for update;

  if not found then raise exception 'Your workspace access is not available.' using errcode = '42501'; end if;
  if requested_capability not in ('edit', 'import', 'manage_records', 'manage_membership') then
    raise exception 'Unsupported people capability.' using errcode = '22023';
  end if;
  if active_role not in ('owner', 'admin', 'people_administrator', 'people_editor') then
    raise exception 'You do not have permission to change people.' using errcode = '42501';
  end if;
  if requested_capability in ('import', 'manage_records', 'manage_membership') and active_role not in ('owner', 'admin', 'people_administrator') then
    raise exception 'You do not have permission for that people action.' using errcode = '42501';
  end if;
  return active_role;
end $$;

create or replace function public.read_workspace_study(candidate_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare active_role public.eglise_role;
begin
  active_role := public.assert_active_feedback_member(candidate_workspace_id);
  if active_role not in ('owner', 'admin', 'people_administrator') then raise exception 'You do not have permission to view study classes.' using errcode = '42501'; end if;
  return coalesce((select jsonb_build_object('register', register, 'version', version) from public.workspace_study_registers where workspace_id = candidate_workspace_id), '{"register":{"classes":[]},"version":0}'::jsonb);
end $$;

create or replace function public.resolve_workspace_feedback(
  candidate_workspace_id uuid,
  candidate_feedback_id uuid,
  should_resolve boolean,
  requested_mutation_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  active_role public.eglise_role;
  canonical_input jsonb := jsonb_build_object('resolved', should_resolve);
  existing_mutation public.workspace_feedback_mutations%rowtype;
begin
  active_role := public.assert_active_feedback_member(candidate_workspace_id);

  if requested_mutation_id is null or should_resolve is null then
    raise exception 'A mutation ID and resolution state are required.' using errcode = '22023';
  end if;

  if active_role not in ('owner'::public.eglise_role, 'admin'::public.eglise_role, 'people_administrator'::public.eglise_role) then
    raise exception 'Only workspace Owners and People administrators can resolve feedback.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended((select auth.uid())::text || ':' || requested_mutation_id::text, 0)
  );

  select * into existing_mutation
  from public.workspace_feedback_mutations mutation
  where mutation.actor_user_id = (select auth.uid())
    and mutation.mutation_id = requested_mutation_id
  for update;

  if found then
    if existing_mutation.workspace_id = candidate_workspace_id
      and existing_mutation.mutation_kind = 'resolve'
      and existing_mutation.target_feedback_id = candidate_feedback_id
      and existing_mutation.canonical_payload = canonical_input then
      return existing_mutation.result_id;
    end if;

    raise exception 'That mutation ID was already used for a different action.' using errcode = 'P0001';
  end if;

  perform 1
  from public.workspace_feedback feedback
  where feedback.id = candidate_feedback_id
    and feedback.workspace_id = candidate_workspace_id
  for update;

  if not found then
    raise exception 'Feedback was not found.' using errcode = 'P0002';
  end if;

  update public.workspace_feedback
  set
    resolved_at = case when should_resolve then now() else null end,
    resolved_by = case when should_resolve then (select auth.uid()) else null end,
    updated_at = now()
  where id = candidate_feedback_id
    and (should_resolve is distinct from (resolved_at is not null));

  insert into public.workspace_feedback_mutations (
    actor_user_id, mutation_id, workspace_id, mutation_kind, target_feedback_id, canonical_payload, result_id
  )
  values (
    (select auth.uid()),
    requested_mutation_id,
    candidate_workspace_id,
    'resolve',
    candidate_feedback_id,
    canonical_input,
    candidate_feedback_id
  );

  return candidate_feedback_id;
end;
$$;

-- The restricted projection is also used by the service-only create operation.
create or replace function public.restricted_workspace_people(candidate_workspace_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'people', coalesce(jsonb_agg(jsonb_build_object(
      'id', person->'id', 'name', person->'name', 'phone', person->'phone',
      'kind', person->'kind', 'neighbourhood', '', 'journey', '[]'::jsonb,
      'membership', jsonb_build_object('recognised', false, 'assimilationCompletedOn', '',
        'evidence', '', 'recognisedOn', '', 'correctionNote', '', 'history', '[]'::jsonb),
      'recordState', 'active', 'recordHistory', '[]'::jsonb
    ) order by person_id) filter (where person->>'recordState' = 'active'), '[]'::jsonb),
    'version', coalesce((select version from public.workspace_people_versions where workspace_id = candidate_workspace_id), 0)
  ) from public.workspace_people where workspace_id = candidate_workspace_id;
$$;

create or replace function public.read_workspace_people(candidate_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare active_role public.eglise_role;
begin
  active_role := public.assert_active_feedback_member(candidate_workspace_id);

  if active_role in ('facilitator', 'school_facilitator') then
    return public.restricted_workspace_people(candidate_workspace_id);
  end if;

  return (select jsonb_build_object(
    'people', coalesce(jsonb_agg(person order by person_id), '[]'::jsonb),
    'version', coalesce((select version from public.workspace_people_versions where workspace_id = candidate_workspace_id), 0)
  ) from public.workspace_people where workspace_id = candidate_workspace_id);
end;
$$;

create or replace function public.create_workspace_person(
  candidate_workspace_id uuid,
  actor_user_id uuid,
  expected_people_version bigint,
  new_person jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  active_role public.eglise_role;
  current_version bigint;
  person_key text := new_person->>'id';
  recorded_on text := new_person#>>'{journey,0,recordedOn}';
  canonical_person jsonb;
begin
  select role into active_role from public.workspace_memberships
  where workspace_id = candidate_workspace_id and user_id = actor_user_id and revoked_at is null
  for update;

  if not found or active_role not in ('facilitator', 'school_facilitator') then
    raise exception 'You do not have permission to create people here.' using errcode = '42501';
  end if;

  if expected_people_version is null or expected_people_version < 0 then
    raise exception 'Invalid people version.' using errcode = '22023';
  end if;

  if jsonb_typeof(new_person) is distinct from 'object'
    or coalesce(person_key, '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or jsonb_typeof(new_person->'name') is distinct from 'string'
    or char_length(btrim(coalesce(new_person->>'name', ''))) not between 1 and 120
    or new_person->>'name' <> btrim(new_person->>'name')
    or jsonb_typeof(new_person->'phone') is distinct from 'string'
    or char_length(btrim(coalesce(new_person->>'phone', ''))) not between 1 and 32
    or new_person->>'phone' <> btrim(new_person->>'phone')
    or jsonb_typeof(new_person->'neighbourhood') is distinct from 'string'
    or char_length(coalesce(new_person->>'neighbourhood', '')) > 120
    or new_person->>'neighbourhood' <> btrim(new_person->>'neighbourhood')
    or coalesce(new_person->>'kind', '') not in ('person', 'visitor', 'first-timer')
    or coalesce(recorded_on, '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Invalid person record.' using errcode = '22023';
  end if;

  canonical_person := jsonb_build_object(
    'id', person_key, 'name', new_person->>'name', 'phone', new_person->>'phone',
    'kind', new_person->>'kind', 'neighbourhood', new_person->>'neighbourhood',
    'journey', jsonb_build_array(jsonb_build_object('stage', new_person->>'kind', 'recordedOn', recorded_on, 'note', '')),
    'membership', jsonb_build_object('recognised', false, 'assimilationCompletedOn', '',
      'evidence', '', 'recognisedOn', '', 'correctionNote', '', 'history', '[]'::jsonb),
    'recordState', 'active',
    'recordHistory', jsonb_build_array(jsonb_build_object('action', 'created', 'recordedOn', recorded_on, 'note', 'Person record created.'))
  );

  if new_person <> canonical_person then
    raise exception 'Invalid person record.' using errcode = '22023';
  end if;

  insert into public.workspace_people_versions(workspace_id) values(candidate_workspace_id) on conflict do nothing;
  select version into current_version from public.workspace_people_versions where workspace_id = candidate_workspace_id for update;

  if current_version <> expected_people_version then
    raise exception 'People records changed. Refresh and try again.' using errcode = '40001';
  end if;

  insert into public.workspace_people(workspace_id, person_id, person) values(candidate_workspace_id, person_key, canonical_person);
  update public.workspace_people_versions set version = version + 1 where workspace_id = candidate_workspace_id;
  insert into public.audit_events (workspace_id, actor_user_id, action, target_type, metadata)
  values (candidate_workspace_id, actor_user_id, 'people_directory_changed', 'workspace_people', jsonb_build_object('capability', 'create', 'changed_count', 1));

  return public.restricted_workspace_people(candidate_workspace_id);
end;
$$;

revoke all on function public.restricted_workspace_people(uuid), public.create_workspace_person(uuid, uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.create_workspace_person(uuid, uuid, bigint, jsonb) to service_role;

commit;

-- 202612040003_enforce_assigned_feedback_roles
begin;

-- Owner previews and old People grants retain their established feedback behaviour.
-- For users assigned a workspace role, the membership supplies the role for every RPC.
create or replace function public.assigned_feedback_role(candidate_workspace_id uuid, requested_role text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  membership_role public.eglise_role := public.assert_active_feedback_member(candidate_workspace_id);
begin
  if membership_role in ('admin', 'facilitator', 'school_facilitator') then
    return membership_role::text;
  end if;

  return requested_role;
end;
$$;

create or replace function public.assert_feedback_thread_access(candidate_workspace_id uuid, candidate_feedback_id uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  assigned_role text := public.assigned_feedback_role(candidate_workspace_id, null);
begin
  if assigned_role in ('facilitator', 'school_facilitator') and not exists (
    select 1 from public.workspace_feedback
    where workspace_id = candidate_workspace_id and id = candidate_feedback_id
      and author_role = assigned_role
  ) then
    raise exception 'Feedback was not found.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.assigned_feedback_role(uuid, text),
  public.assert_feedback_thread_access(uuid, uuid) from public, anon, authenticated;

create or replace function public.create_workspace_feedback(
  candidate_workspace_id uuid,
  feedback_type text,
  feedback_source text,
  feedback_subject text,
  feedback_body text,
  requested_mutation_id uuid,
  feedback_author_role text default null,
  feedback_area_label text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalised_type text := lower(btrim(feedback_type));
  normalised_source text := lower(btrim(feedback_source));
  normalised_subject text := regexp_replace(feedback_subject, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  normalised_body text := regexp_replace(feedback_body, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  normalised_role text := nullif(lower(btrim(coalesce(feedback_author_role, ''))), '');
  normalised_area_label text := nullif(
    regexp_replace(coalesce(feedback_area_label, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g'),
    ''
  );
  canonical_input jsonb;
  existing_mutation public.workspace_feedback_mutations%rowtype;
  feedback_id uuid;
begin
  normalised_role := public.assigned_feedback_role(candidate_workspace_id, normalised_role);

  if requested_mutation_id is null then
    raise exception 'A mutation ID is required.' using errcode = '22023';
  end if;

  if normalised_type not in ('comment', 'question', 'issue', 'improvement', 'ui_issue')
    or normalised_source not in (
      'workspace', 'people', 'attendance', 'reports', 'welfare', 'bible-study', 'care-school',
      'resources', 'announcements', 'settings', 'feedback', 'general'
    )
    or (normalised_role is not null and normalised_role not in ('owner', 'admin', 'facilitator', 'school_facilitator'))
    or (normalised_area_label is not null and char_length(normalised_area_label) > 80)
    or char_length(normalised_subject) not between 1 and 120
    or char_length(normalised_body) not between 1 and 2000 then
    raise exception 'Enter valid feedback details.' using errcode = '22023';
  end if;

  canonical_input := jsonb_build_object(
    'areaLabel', normalised_area_label,
    'authorRole', normalised_role,
    'body', normalised_body,
    'source', normalised_source,
    'subject', normalised_subject,
    'type', normalised_type
  );

  perform pg_advisory_xact_lock(
    hashtextextended((select auth.uid())::text || ':' || requested_mutation_id::text, 0)
  );

  select * into existing_mutation
  from public.workspace_feedback_mutations mutation
  where mutation.actor_user_id = (select auth.uid())
    and mutation.mutation_id = requested_mutation_id
  for update;

  if found then
    if existing_mutation.workspace_id = candidate_workspace_id
      and existing_mutation.mutation_kind = 'create'
      and existing_mutation.target_feedback_id is null
      and existing_mutation.canonical_payload = canonical_input then
      return existing_mutation.result_id;
    end if;

    raise exception 'That mutation ID was already used for a different action.' using errcode = 'P0001';
  end if;

  insert into public.workspace_feedback (
    workspace_id,
    feedback_type,
    source,
    author_role,
    area_label,
    subject,
    body,
    author_user_id
  )
  values (
    candidate_workspace_id,
    normalised_type,
    normalised_source,
    normalised_role,
    normalised_area_label,
    normalised_subject,
    normalised_body,
    (select auth.uid())
  )
  returning id into feedback_id;

  insert into public.workspace_feedback_mutations (
    actor_user_id,
    mutation_id,
    workspace_id,
    mutation_kind,
    target_feedback_id,
    canonical_payload,
    result_id
  )
  values (
    (select auth.uid()),
    requested_mutation_id,
    candidate_workspace_id,
    'create',
    null,
    canonical_input,
    feedback_id
  );

  return feedback_id;
end;
$$;

create or replace function public.list_workspace_feedback(
  candidate_workspace_id uuid,
  status_filter text default 'open',
  requested_page_size integer default 10,
  requested_page integer default 1,
  viewer_role text default null,
  role_filter text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  normalised_status text := lower(btrim(coalesce(status_filter, 'open')));
  normalised_viewer_role text := nullif(lower(btrim(coalesce(viewer_role, ''))), '');
  normalised_role_filter text := nullif(lower(btrim(coalesce(role_filter, ''))), '');
  page_size integer := least(greatest(coalesce(requested_page_size, 10), 1), 200);
  page_number integer := least(greatest(coalesce(requested_page, 1), 1), 100000);
  result jsonb;
begin
  normalised_viewer_role := public.assigned_feedback_role(candidate_workspace_id, normalised_viewer_role);

  if normalised_status not in ('open', 'all') then
    raise exception 'Choose open or all feedback.' using errcode = '22023';
  end if;

  select least(page_number, greatest(1, ceil(count(*)::numeric / page_size)::integer))
  into page_number
  from public.workspace_feedback feedback
  where feedback.workspace_id = candidate_workspace_id
    and (normalised_status = 'all' or feedback.resolved_at is null)
    and (
      normalised_viewer_role is null
      or (
        normalised_viewer_role = 'admin'
        and (
          normalised_role_filter is null
          or coalesce(feedback.author_role, 'admin') = normalised_role_filter
        )
      )
      or (
        normalised_viewer_role <> 'admin'
        and feedback.author_role = normalised_viewer_role
      )
    );

  with filtered_feedback as (
    select feedback.*
    from public.workspace_feedback feedback
    where feedback.workspace_id = candidate_workspace_id
      and (normalised_status = 'all' or feedback.resolved_at is null)
      and (
        normalised_viewer_role is null
        or (
          normalised_viewer_role = 'admin'
          and (
            normalised_role_filter is null
            or coalesce(feedback.author_role, 'admin') = normalised_role_filter
          )
        )
        or (
          normalised_viewer_role <> 'admin'
          and feedback.author_role = normalised_viewer_role
        )
      )
  ), paged_feedback as (
    select * from filtered_feedback
    order by updated_at desc, id desc
    limit page_size offset (page_number - 1) * page_size
  )
  select jsonb_build_object(
    'page', page_number,
    'total', (select count(*) from filtered_feedback),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', feedback.id,
        'type', feedback.feedback_type,
        'source', feedback.source,
        'authorRole', feedback.author_role,
        'areaLabel', feedback.area_label,
        'subject', feedback.subject,
        'body', feedback.body,
        'authorName', coalesce(profile.full_name, 'Workspace member'),
        'createdAt', feedback.created_at,
        'updatedAt', feedback.updated_at,
        'resolvedAt', feedback.resolved_at,
        'isUnread', exists (
          select 1 from (
            select feedback.author_user_id as author_user_id, 1::bigint as activity_version
            union all
            select reply.author_user_id, reply.activity_version
            from public.workspace_feedback_replies reply
            where reply.feedback_id = feedback.id
          ) event
          where event.author_user_id <> (select auth.uid())
            and event.activity_version > public.feedback_member_seen_version(
              candidate_workspace_id, feedback.id, (select auth.uid())
            )
        )
      ) order by feedback.updated_at desc, feedback.id desc)
      from paged_feedback feedback
      left join public.profiles profile on profile.id = feedback.author_user_id
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

create or replace function public.get_workspace_feedback(
  candidate_workspace_id uuid,
  candidate_feedback_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare result jsonb;
begin
  perform public.assert_feedback_thread_access(candidate_workspace_id, candidate_feedback_id);

  select jsonb_build_object(
    'activityVersion', feedback.activity_version,
    'item', jsonb_build_object(
      'id', feedback.id,
      'type', feedback.feedback_type,
      'source', feedback.source,
      'authorRole', feedback.author_role,
      'areaLabel', feedback.area_label,
      'subject', feedback.subject,
      'body', feedback.body,
      'authorName', coalesce(author.full_name, 'Workspace member'),
      'createdAt', feedback.created_at,
      'updatedAt', feedback.updated_at,
      'resolvedAt', feedback.resolved_at,
      'isOwn', feedback.author_user_id = (select auth.uid())
    ),
    'replies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', reply.id,
        'body', reply.body,
        'authorName', coalesce(author_profile.full_name, 'Workspace member'),
        'createdAt', reply.created_at,
        'isOwn', reply.author_user_id = (select auth.uid())
      ) order by reply.created_at, reply.id)
      from public.workspace_feedback_replies reply
      left join public.profiles author_profile on author_profile.id = reply.author_user_id
      where reply.feedback_id = feedback.id
    ), '[]'::jsonb)
  ) into result
  from public.workspace_feedback feedback
  left join public.profiles author on author.id = feedback.author_user_id
  where feedback.id = candidate_feedback_id and feedback.workspace_id = candidate_workspace_id;

  if result is null then raise exception 'Feedback was not found.' using errcode = 'P0002'; end if;
  return result;
end;
$$;

create or replace function public.reply_to_workspace_feedback(
  candidate_workspace_id uuid, candidate_feedback_id uuid, reply_body text, requested_mutation_id uuid
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  normalised_body text := regexp_replace(reply_body, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  canonical_input jsonb; existing_mutation public.workspace_feedback_mutations%rowtype; reply_id uuid;
  next_activity_version bigint;
begin
  perform public.assert_feedback_thread_access(candidate_workspace_id, candidate_feedback_id);
  if requested_mutation_id is null or char_length(normalised_body) not between 1 and 2000 then
    raise exception 'Enter a valid reply.' using errcode = '22023';
  end if;
  canonical_input := jsonb_build_object('body', normalised_body);
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text || ':' || requested_mutation_id::text, 0));
  select * into existing_mutation from public.workspace_feedback_mutations mutation
  where mutation.actor_user_id = (select auth.uid()) and mutation.mutation_id = requested_mutation_id for update;
  if found then
    if existing_mutation.workspace_id = candidate_workspace_id and existing_mutation.mutation_kind = 'reply'
      and existing_mutation.target_feedback_id = candidate_feedback_id and existing_mutation.canonical_payload = canonical_input then
      return existing_mutation.result_id;
    end if;
    raise exception 'That mutation ID was already used for a different action.' using errcode = 'P0001';
  end if;
  select activity_version + 1 into next_activity_version from public.workspace_feedback feedback
  where feedback.id = candidate_feedback_id and feedback.workspace_id = candidate_workspace_id for update;
  if not found then raise exception 'Feedback was not found.' using errcode = 'P0002'; end if;
  insert into public.workspace_feedback_replies (feedback_id, author_user_id, body, activity_version)
  values (candidate_feedback_id, (select auth.uid()), normalised_body, next_activity_version) returning id into reply_id;
  update public.workspace_feedback set updated_at = now(), activity_version = next_activity_version where id = candidate_feedback_id;
  insert into public.workspace_feedback_mutations (actor_user_id, mutation_id, workspace_id, mutation_kind, target_feedback_id, canonical_payload, result_id)
  values ((select auth.uid()), requested_mutation_id, candidate_workspace_id, 'reply', candidate_feedback_id, canonical_input, reply_id);
  return reply_id;
end;
$$;

create or replace function public.mark_workspace_feedback_read(
  candidate_workspace_id uuid, candidate_feedback_id uuid, requested_activity_version bigint
)
returns bigint language plpgsql security definer set search_path = '' as $$
declare current_activity_version bigint; stored_activity_version bigint;
begin
  perform public.assert_feedback_thread_access(candidate_workspace_id, candidate_feedback_id);
  if requested_activity_version is null or requested_activity_version < 0 then
    raise exception 'A valid activity version is required.' using errcode = '22023';
  end if;
  select activity_version into current_activity_version from public.workspace_feedback feedback
  where feedback.id = candidate_feedback_id and feedback.workspace_id = candidate_workspace_id;
  if not found then raise exception 'Feedback was not found.' using errcode = 'P0002'; end if;
  insert into public.workspace_feedback_read_receipts (workspace_id, feedback_id, user_id, activity_version)
  values (candidate_workspace_id, candidate_feedback_id, (select auth.uid()), least(requested_activity_version, current_activity_version))
  on conflict (user_id, feedback_id) do update
  set activity_version = greatest(
    public.workspace_feedback_read_receipts.activity_version,
    excluded.activity_version
  ), read_at = now()
  returning activity_version into stored_activity_version;
  return public.count_unread_workspace_feedback(candidate_workspace_id);
end;
$$;

create or replace function public.count_unread_workspace_feedback(candidate_workspace_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  unread_count bigint;
  assigned_role text := public.assigned_feedback_role(candidate_workspace_id, null);
begin
  select count(*) into unread_count
  from public.workspace_feedback feedback
  where feedback.workspace_id = candidate_workspace_id
    and (assigned_role is null or assigned_role = 'admin' or feedback.author_role = assigned_role)
    and exists (
      select 1 from (
        select feedback.author_user_id as author_user_id, 1::bigint as activity_version
        union all
        select reply.author_user_id, reply.activity_version
        from public.workspace_feedback_replies reply
        where reply.feedback_id = feedback.id
      ) event
      where event.author_user_id <> (select auth.uid())
        and event.activity_version > public.feedback_member_seen_version(
          candidate_workspace_id, feedback.id, (select auth.uid())
        )
    );

  return unread_count;
end;
$$;

commit;

-- 202612040004_canonicalize_legacy_administrators
begin;

-- Match invitation acceptance's lock order and block concurrent writes until
-- both the write guards and the backfill are in place.
lock table public.workspace_invites, public.workspace_memberships in exclusive mode;

create or replace function public.canonicalize_effective_workspace_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.role := 'admin'::public.eglise_role;
  return new;
end;
$$;

revoke all on function public.canonicalize_effective_workspace_role() from public, anon, authenticated, service_role;

drop trigger if exists canonicalize_effective_workspace_role on public.workspace_invites;
create trigger canonicalize_effective_workspace_role
before insert or update on public.workspace_invites
for each row
when (
  new.role = 'people_administrator'::public.eglise_role
  and new.accepted_at is null
  and new.revoked_at is null
  and new.expires_at > now()
)
execute function public.canonicalize_effective_workspace_role();

drop trigger if exists canonicalize_effective_workspace_role on public.workspace_memberships;
create trigger canonicalize_effective_workspace_role
before insert or update on public.workspace_memberships
for each row
when (
  new.role = 'people_administrator'::public.eglise_role
  and new.revoked_at is null
)
execute function public.canonicalize_effective_workspace_role();

-- Preserve inactive historical records and all status and audit columns.
update public.workspace_invites
set role = 'admin'::public.eglise_role
where role = 'people_administrator'::public.eglise_role
  and accepted_at is null
  and revoked_at is null
  and expires_at > now();

update public.workspace_memberships
set role = 'admin'::public.eglise_role
where role = 'people_administrator'::public.eglise_role
  and revoked_at is null;

commit;
