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
