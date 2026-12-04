begin;

-- The application HMACs the client address before calling the RPC.
create table public.google_sign_in_attempts (
  client_hash text primary key check (client_hash ~ '^[0-9a-f]{64}$'),
  window_ends_at timestamptz not null,
  attempts integer not null check (attempts between 1 and 20)
);

create index google_sign_in_attempts_expiry_idx
  on public.google_sign_in_attempts (window_ends_at);

alter table public.google_sign_in_attempts enable row level security;
revoke all on public.google_sign_in_attempts from public, anon, authenticated, service_role;

create index workspace_invites_pending_email_created_idx
  on public.workspace_invites (email, created_at desc)
  where accepted_at is null and revoked_at is null;

create function public.check_google_sign_in(candidate_email text, client_key text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalised_email text := lower(btrim(coalesce(candidate_email, '')));
  checked_at timestamptz := statement_timestamp();
begin
  if client_key is null or client_key !~ '^[0-9a-f]{64}$'
    or length(normalised_email) > 254
    or normalised_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    return 'denied';
  end if;

  -- Workers share one counter. The conflict row lock serializes increments and resets.
  insert into public.google_sign_in_attempts as bucket (client_hash, window_ends_at, attempts)
  values (client_key, checked_at + interval '5 minutes', 1)
  on conflict (client_hash) do update
  set attempts = case when bucket.window_ends_at <= checked_at then 1 else bucket.attempts + 1 end,
      window_ends_at = case when bucket.window_ends_at <= checked_at then excluded.window_ends_at
                            else bucket.window_ends_at end
  where bucket.window_ends_at <= checked_at or bucket.attempts < 20;

  if not found then
    return 'rate_limited';
  end if;

  -- Reclaim expired counters in small batches without waiting on other clients.
  delete from public.google_sign_in_attempts
  where client_hash in (
    select expired.client_hash
    from public.google_sign_in_attempts expired
    where expired.window_ends_at <= checked_at
    order by expired.window_ends_at
    limit 100
    for update skip locked
  );

  return (
    with memberships as (
      select membership.workspace_id, membership.revoked_at
      from public.workspace_memberships membership
      join auth.users account on account.id = membership.user_id
      where lower(btrim(account.email)) = normalised_email
    ), latest_invite as (
      select invite.workspace_id, invite.role, invite.created_at
      from public.workspace_invites invite
      where invite.email = normalised_email
        and invite.accepted_at is null
        and invite.revoked_at is null
        and invite.expires_at > checked_at
      order by invite.created_at desc
      limit 1
    )
    select case when exists (select 1 from memberships where revoked_at is null)
      or exists (
        select 1
        from latest_invite invite
        where not exists (
          select 1 from memberships membership
          where membership.workspace_id = invite.workspace_id
            and membership.revoked_at >= invite.created_at
        )
        and (invite.role <> 'owner'::public.eglise_role or not exists (
          select 1 from public.workspace_memberships active_owner
          where active_owner.workspace_id = invite.workspace_id
            and active_owner.role = 'owner'::public.eglise_role
            and active_owner.revoked_at is null
        ))
      ) then 'eligible' else 'denied' end
  );
end;
$$;

alter function public.check_google_sign_in(text, text) owner to postgres;
revoke all on function public.check_google_sign_in(text, text) from public, anon, authenticated;
grant execute on function public.check_google_sign_in(text, text) to service_role;

commit;
