begin;

alter table public.workspace_feedback
  add column if not exists author_role text check (
    author_role is null or author_role in ('owner', 'admin', 'facilitator', 'school_facilitator')
  ),
  add column if not exists area_label text check (
    area_label is null
    or char_length(regexp_replace(area_label, '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 1 and 80
  );

create index if not exists workspace_feedback_workspace_role_idx
  on public.workspace_feedback (workspace_id, author_role, updated_at desc, id desc);

drop function if exists public.create_workspace_feedback(uuid, text, text, text, text, uuid);
drop function if exists public.list_workspace_feedback(uuid, text, integer, integer);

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
  perform public.assert_active_feedback_member(candidate_workspace_id);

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
  perform public.assert_active_feedback_member(candidate_workspace_id);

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
  perform public.assert_active_feedback_member(candidate_workspace_id);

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

alter function public.create_workspace_feedback(uuid, text, text, text, text, uuid, text, text) owner to postgres;
alter function public.list_workspace_feedback(uuid, text, integer, integer, text, text) owner to postgres;
alter function public.get_workspace_feedback(uuid, uuid) owner to postgres;

revoke all on function public.create_workspace_feedback(uuid, text, text, text, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.list_workspace_feedback(uuid, text, integer, integer, text, text) from public, anon, authenticated;

grant execute on function public.create_workspace_feedback(uuid, text, text, text, text, uuid, text, text) to authenticated;
grant execute on function public.list_workspace_feedback(uuid, text, integer, integer, text, text) to authenticated;

commit;
