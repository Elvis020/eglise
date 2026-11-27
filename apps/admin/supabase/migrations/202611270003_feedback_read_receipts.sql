begin;

alter table public.workspace_feedback
  add column activity_version bigint not null default 1;

alter table public.workspace_feedback_replies
  add column activity_version bigint;

with numbered_replies as (
  select
    reply.id,
    row_number() over (
      partition by reply.feedback_id
      order by reply.created_at, reply.id
    ) + 1 as activity_version
  from public.workspace_feedback_replies reply
)
update public.workspace_feedback_replies reply
set activity_version = numbered_replies.activity_version
from numbered_replies
where numbered_replies.id = reply.id;

alter table public.workspace_feedback_replies
  alter column activity_version set not null;

create unique index workspace_feedback_reply_version_idx
  on public.workspace_feedback_replies (feedback_id, activity_version);

update public.workspace_feedback feedback
set activity_version = greatest(
  feedback.activity_version,
  coalesce(
    (
      select max(reply.activity_version)
      from public.workspace_feedback_replies reply
      where reply.feedback_id = feedback.id
    ),
    1
  )
);

create table public.workspace_feedback_read_receipts (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  feedback_id uuid not null references public.workspace_feedback(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_version bigint not null check (activity_version >= 0),
  read_at timestamptz not null default now(),
  primary key (user_id, feedback_id)
);

create index workspace_feedback_read_receipts_workspace_user_idx
  on public.workspace_feedback_read_receipts (workspace_id, user_id, feedback_id);

alter table public.workspace_feedback_read_receipts enable row level security;
revoke all on table public.workspace_feedback_read_receipts from public, anon, authenticated;

-- Existing members have already had the historic conversation available to them.
insert into public.workspace_feedback_read_receipts (
  workspace_id, feedback_id, user_id, activity_version
)
select feedback.workspace_id, feedback.id, membership.user_id, feedback.activity_version
from public.workspace_feedback feedback
join public.workspace_memberships membership
  on membership.workspace_id = feedback.workspace_id
 and membership.revoked_at is null
on conflict (user_id, feedback_id) do update
set activity_version = greatest(
  public.workspace_feedback_read_receipts.activity_version,
  excluded.activity_version
);

create or replace function public.feedback_member_seen_version(
  candidate_workspace_id uuid,
  candidate_feedback_id uuid,
  candidate_user_id uuid
)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    coalesce(receipt.activity_version, 0),
    coalesce((
      select max(event.activity_version)
      from (
        select 1::bigint as activity_version, feedback.created_at
        from public.workspace_feedback feedback
        where feedback.id = candidate_feedback_id
        union all
        select reply.activity_version, reply.created_at
        from public.workspace_feedback_replies reply
        where reply.feedback_id = candidate_feedback_id
      ) event
      where event.created_at < membership.created_at
    ), 0)
  )
  from public.workspace_memberships membership
  left join public.workspace_feedback_read_receipts receipt
    on receipt.workspace_id = candidate_workspace_id
   and receipt.feedback_id = candidate_feedback_id
   and receipt.user_id = candidate_user_id
  where membership.workspace_id = candidate_workspace_id
    and membership.user_id = candidate_user_id
    and membership.revoked_at is null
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

  select least(page_number, greatest(1, ceil(count(*)::numeric / page_size)::integer))
  into page_number
  from public.workspace_feedback feedback
  where feedback.workspace_id = candidate_workspace_id
    and (normalised_status = 'all' or feedback.resolved_at is null);

  with filtered_feedback as (
    select feedback.*
    from public.workspace_feedback feedback
    where feedback.workspace_id = candidate_workspace_id
      and (normalised_status = 'all' or feedback.resolved_at is null)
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
        'id', feedback.id, 'type', feedback.feedback_type, 'source', feedback.source,
        'subject', feedback.subject, 'body', feedback.body,
        'authorName', coalesce(profile.full_name, 'Workspace member'),
        'createdAt', feedback.created_at, 'updatedAt', feedback.updated_at,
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
      'id', feedback.id, 'type', feedback.feedback_type, 'source', feedback.source,
      'subject', feedback.subject, 'body', feedback.body,
      'authorName', coalesce(author.full_name, 'Workspace member'),
      'createdAt', feedback.created_at, 'updatedAt', feedback.updated_at,
      'resolvedAt', feedback.resolved_at,
      'isOwn', feedback.author_user_id = (select auth.uid())
    ),
    'replies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', reply.id, 'body', reply.body,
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
  perform public.assert_active_feedback_member(candidate_workspace_id);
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

create or replace function public.count_unread_workspace_feedback(candidate_workspace_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare unread_count bigint;
begin
  perform public.assert_active_feedback_member(candidate_workspace_id);

  select count(*) into unread_count
  from public.workspace_feedback feedback
  where feedback.workspace_id = candidate_workspace_id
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

create or replace function public.mark_workspace_feedback_read(
  candidate_workspace_id uuid, candidate_feedback_id uuid, requested_activity_version bigint
)
returns bigint language plpgsql security definer set search_path = '' as $$
declare current_activity_version bigint; stored_activity_version bigint;
begin
  perform public.assert_active_feedback_member(candidate_workspace_id);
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

alter function public.feedback_member_seen_version(uuid, uuid, uuid) owner to postgres;
alter function public.list_workspace_feedback(uuid, text, integer, integer) owner to postgres;
alter function public.get_workspace_feedback(uuid, uuid) owner to postgres;
alter function public.reply_to_workspace_feedback(uuid, uuid, text, uuid) owner to postgres;
alter function public.count_unread_workspace_feedback(uuid) owner to postgres;
alter function public.mark_workspace_feedback_read(uuid, uuid, bigint) owner to postgres;

revoke all on function public.feedback_member_seen_version(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.list_workspace_feedback(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.get_workspace_feedback(uuid, uuid) from public, anon, authenticated;
revoke all on function public.reply_to_workspace_feedback(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.count_unread_workspace_feedback(uuid) from public, anon, authenticated;
revoke all on function public.mark_workspace_feedback_read(uuid, uuid, bigint) from public, anon, authenticated;

grant execute on function public.list_workspace_feedback(uuid, text, integer, integer) to authenticated;
grant execute on function public.get_workspace_feedback(uuid, uuid) to authenticated;
grant execute on function public.reply_to_workspace_feedback(uuid, uuid, text, uuid) to authenticated;
grant execute on function public.count_unread_workspace_feedback(uuid) to authenticated;
grant execute on function public.mark_workspace_feedback_read(uuid, uuid, bigint) to authenticated;

commit;
