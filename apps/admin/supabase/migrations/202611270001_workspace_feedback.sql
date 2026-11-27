begin;

create table public.workspace_feedback (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  feedback_type text not null check (
    feedback_type in ('comment', 'question', 'issue', 'improvement', 'ui_issue')
  ),
  source text not null check (
    source in (
      'workspace',
      'people',
      'attendance',
      'reports',
      'welfare',
      'bible-study',
      'care-school',
      'resources',
      'announcements',
      'settings',
      'feedback',
      'general'
    )
  ),
  subject text not null check (
    char_length(regexp_replace(subject, '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 1 and 120
  ),
  body text not null check (
    char_length(regexp_replace(body, '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 1 and 2000
  ),
  author_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id)
);

create table public.workspace_feedback_replies (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references public.workspace_feedback(id) on delete cascade,
  author_user_id uuid not null references auth.users(id),
  body text not null check (
    char_length(regexp_replace(body, '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 1 and 2000
  ),
  created_at timestamptz not null default now()
);

create table public.workspace_feedback_mutations (
  actor_user_id uuid not null references auth.users(id) on delete cascade,
  mutation_id uuid not null,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  mutation_kind text not null check (mutation_kind in ('create', 'reply', 'resolve')),
  target_feedback_id uuid references public.workspace_feedback(id) on delete cascade,
  canonical_payload jsonb not null,
  result_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (actor_user_id, mutation_id)
);

create index workspace_feedback_workspace_open_idx
  on public.workspace_feedback (workspace_id, updated_at desc, id desc)
  where resolved_at is null;

create index workspace_feedback_workspace_all_idx
  on public.workspace_feedback (workspace_id, updated_at desc, id desc);

create index workspace_feedback_replies_feedback_created_idx
  on public.workspace_feedback_replies (feedback_id, created_at, id);

alter table public.workspace_feedback enable row level security;
alter table public.workspace_feedback_replies enable row level security;
alter table public.workspace_feedback_mutations enable row level security;

revoke all on table public.workspace_feedback from public, anon, authenticated;
revoke all on table public.workspace_feedback_replies from public, anon, authenticated;
revoke all on table public.workspace_feedback_mutations from public, anon, authenticated;

create or replace function public.assert_active_feedback_member(candidate_workspace_id uuid)
returns public.eglise_role
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  active_role public.eglise_role;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to access workspace feedback.' using errcode = '42501';
  end if;

  select membership.role into active_role
  from public.workspace_memberships membership
  where membership.workspace_id = candidate_workspace_id
    and membership.user_id = (select auth.uid())
    and membership.revoked_at is null;

  if not found then
    raise exception 'Your workspace access is not available.' using errcode = '42501';
  end if;

  return active_role;
end;
$$;

create or replace function public.list_workspace_feedback(
  candidate_workspace_id uuid,
  status_filter text default 'open',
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
  normalised_status text := lower(btrim(coalesce(status_filter, 'open')));
  page_size integer := least(greatest(coalesce(requested_page_size, 10), 1), 10);
  page_number integer := least(greatest(coalesce(requested_page, 1), 1), 100000);
  result jsonb;
begin
  perform public.assert_active_feedback_member(candidate_workspace_id);

  if normalised_status not in ('open', 'all') then
    raise exception 'Choose open or all feedback.' using errcode = '22023';
  end if;

  select least(
    page_number,
    greatest(1, ceil(count(*)::numeric / page_size)::integer)
  ) into page_number
  from public.workspace_feedback feedback
  where feedback.workspace_id = candidate_workspace_id
    and (normalised_status = 'all' or feedback.resolved_at is null);

  with filtered_feedback as (
    select feedback.*
    from public.workspace_feedback feedback
    where feedback.workspace_id = candidate_workspace_id
      and (normalised_status = 'all' or feedback.resolved_at is null)
  ),
  paged_feedback as (
    select *
    from filtered_feedback
    order by updated_at desc, id desc
    limit page_size
    offset (page_number - 1) * page_size
  )
  select jsonb_build_object(
    'page', page_number,
    'total', (select count(*) from filtered_feedback),
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', feedback.id,
            'type', feedback.feedback_type,
            'source', feedback.source,
            'subject', feedback.subject,
            'body', feedback.body,
            'authorName', coalesce(profile.full_name, 'Workspace member'),
            'createdAt', feedback.created_at,
            'updatedAt', feedback.updated_at,
            'resolvedAt', feedback.resolved_at
          )
          order by feedback.updated_at desc, feedback.id desc
        )
        from paged_feedback feedback
        left join public.profiles profile on profile.id = feedback.author_user_id
      ),
      '[]'::jsonb
    )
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
declare
  result jsonb;
begin
  perform public.assert_active_feedback_member(candidate_workspace_id);

  select jsonb_build_object(
    'item', jsonb_build_object(
      'id', feedback.id,
      'type', feedback.feedback_type,
      'source', feedback.source,
      'subject', feedback.subject,
      'body', feedback.body,
      'authorName', coalesce(author.full_name, 'Workspace member'),
      'createdAt', feedback.created_at,
      'updatedAt', feedback.updated_at,
      'resolvedAt', feedback.resolved_at
    ),
    'replies', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', reply.id,
            'body', reply.body,
            'authorName', coalesce(author_profile.full_name, 'Workspace member'),
            'createdAt', reply.created_at
          )
          order by reply.created_at, reply.id
        )
        from public.workspace_feedback_replies reply
        left join public.profiles author_profile on author_profile.id = reply.author_user_id
        where reply.feedback_id = feedback.id
      ),
      '[]'::jsonb
    )
  ) into result
  from public.workspace_feedback feedback
  left join public.profiles author on author.id = feedback.author_user_id
  where feedback.id = candidate_feedback_id
    and feedback.workspace_id = candidate_workspace_id;

  if result is null then
    raise exception 'Feedback was not found.' using errcode = 'P0002';
  end if;

  return result;
end;
$$;

create or replace function public.create_workspace_feedback(
  candidate_workspace_id uuid,
  feedback_type text,
  feedback_source text,
  feedback_subject text,
  feedback_body text,
  requested_mutation_id uuid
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
    or char_length(normalised_subject) not between 1 and 120
    or char_length(normalised_body) not between 1 and 2000 then
    raise exception 'Enter valid feedback details.' using errcode = '22023';
  end if;

  canonical_input := jsonb_build_object(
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
    workspace_id, feedback_type, source, subject, body, author_user_id
  )
  values (
    candidate_workspace_id,
    normalised_type,
    normalised_source,
    normalised_subject,
    normalised_body,
    (select auth.uid())
  )
  returning id into feedback_id;

  insert into public.workspace_feedback_mutations (
    actor_user_id, mutation_id, workspace_id, mutation_kind, target_feedback_id, canonical_payload, result_id
  )
  values (
    (select auth.uid()), requested_mutation_id, candidate_workspace_id, 'create', null, canonical_input, feedback_id
  );

  return feedback_id;
end;
$$;

create or replace function public.reply_to_workspace_feedback(
  candidate_workspace_id uuid,
  candidate_feedback_id uuid,
  reply_body text,
  requested_mutation_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalised_body text := regexp_replace(reply_body, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  canonical_input jsonb;
  existing_mutation public.workspace_feedback_mutations%rowtype;
  reply_id uuid;
begin
  perform public.assert_active_feedback_member(candidate_workspace_id);

  if requested_mutation_id is null then
    raise exception 'A mutation ID is required.' using errcode = '22023';
  end if;

  if char_length(normalised_body) not between 1 and 2000 then
    raise exception 'Enter a valid reply.' using errcode = '22023';
  end if;

  canonical_input := jsonb_build_object('body', normalised_body);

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
      and existing_mutation.mutation_kind = 'reply'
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

  insert into public.workspace_feedback_replies (feedback_id, author_user_id, body)
  values (candidate_feedback_id, (select auth.uid()), normalised_body)
  returning id into reply_id;

  update public.workspace_feedback
  set updated_at = now()
  where id = candidate_feedback_id;

  insert into public.workspace_feedback_mutations (
    actor_user_id, mutation_id, workspace_id, mutation_kind, target_feedback_id, canonical_payload, result_id
  )
  values (
    (select auth.uid()), requested_mutation_id, candidate_workspace_id, 'reply', candidate_feedback_id, canonical_input, reply_id
  );

  return reply_id;
end;
$$;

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

  if active_role not in ('owner'::public.eglise_role, 'people_administrator'::public.eglise_role) then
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

alter function public.assert_active_feedback_member(uuid) owner to postgres;
alter function public.list_workspace_feedback(uuid, text, integer, integer) owner to postgres;
alter function public.get_workspace_feedback(uuid, uuid) owner to postgres;
alter function public.create_workspace_feedback(uuid, text, text, text, text, uuid) owner to postgres;
alter function public.reply_to_workspace_feedback(uuid, uuid, text, uuid) owner to postgres;
alter function public.resolve_workspace_feedback(uuid, uuid, boolean, uuid) owner to postgres;

revoke all on function public.assert_active_feedback_member(uuid) from public, anon, authenticated;
revoke all on function public.list_workspace_feedback(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.get_workspace_feedback(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_workspace_feedback(uuid, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.reply_to_workspace_feedback(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.resolve_workspace_feedback(uuid, uuid, boolean, uuid) from public, anon, authenticated;

grant execute on function public.list_workspace_feedback(uuid, text, integer, integer) to authenticated;
grant execute on function public.get_workspace_feedback(uuid, uuid) to authenticated;
grant execute on function public.create_workspace_feedback(uuid, text, text, text, text, uuid) to authenticated;
grant execute on function public.reply_to_workspace_feedback(uuid, uuid, text, uuid) to authenticated;
grant execute on function public.resolve_workspace_feedback(uuid, uuid, boolean, uuid) to authenticated;

commit;
