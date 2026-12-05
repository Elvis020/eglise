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
  if not exists (
    select 1 from public.workspace_memberships
    where workspace_id = candidate_workspace_id
      and user_id = (select auth.uid())
      and revoked_at is null
      and role in ('owner', 'admin', 'people_administrator')
  ) then
    raise exception 'Only an Owner or Admin can invite people.' using errcode = '42501';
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

  -- Serialize with a concurrent Google claim before checking membership.
  perform 1 from public.workspace_invites
  where workspace_id = candidate_workspace_id and email = normalised_email
    and accepted_at is null and revoked_at is null
  for update;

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

  if not public.is_workspace_owner(candidate_workspace_id) and exists (
    select 1 from public.workspace_invites where workspace_id = candidate_workspace_id
      and email = normalised_email and accepted_at is null and revoked_at is null
      and expires_at > now()
  ) then
    raise exception 'This email address already has a pending invitation.' using errcode = '23505';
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

commit;
