begin;

revoke all on function public.claim_manual_invite(text, uuid, text, text) from public, service_role;
drop function if exists public.claim_manual_invite(text, uuid, text, text);

-- Clean up stale or duplicate pending invitations before switching to
-- non-expiring email-and-role invitations:
-- 1. Keep only the newest pending invite per (workspace_id, email).
with ranked_pending as (
  select
    id,
    row_number() over (
      partition by workspace_id, email
      order by created_at desc, id desc
    ) as row_num
  from public.workspace_invites
  where accepted_at is null
    and revoked_at is null
)
update public.workspace_invites invite
set revoked_at = now()
from ranked_pending
where invite.id = ranked_pending.id
  and ranked_pending.row_num > 1;

-- 2. Revoke pending invites for emails that already have an active membership
--    or were created before the member's revocation.
update public.workspace_invites invite
set revoked_at = now()
from public.workspace_memberships membership
join auth.users account on account.id = membership.user_id
where invite.workspace_id = membership.workspace_id
  and invite.email = lower(btrim(coalesce(account.email, '')))
  and invite.accepted_at is null
  and invite.revoked_at is null
  and (
    membership.revoked_at is null
    or invite.created_at <= membership.revoked_at
  );

-- 3. Remove stored bearer link ciphertexts and extend valid pending invites.
update public.workspace_invites
set token_ciphertext = null,
    expires_at = greatest(expires_at, now() + interval '10 years')
where accepted_at is null
  and revoked_at is null
  and expires_at > now();

create unique index if not exists workspace_invites_workspace_email_pending_uidx
  on public.workspace_invites (workspace_id, email)
  where accepted_at is null and revoked_at is null;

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

  if invited_role not in (
    'people_administrator'::public.eglise_role,
    'people_editor'::public.eglise_role,
    'people_viewer'::public.eglise_role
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

alter function public.create_workspace_invite(uuid, text, public.eglise_role, timestamptz, text, text) owner to postgres;

revoke all on function public.create_workspace_invite(uuid, text, public.eglise_role, timestamptz, text, text) from public, anon;
grant execute on function public.create_workspace_invite(uuid, text, public.eglise_role, timestamptz, text, text) to authenticated;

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
  current_role public.eglise_role;
begin
  if not public.is_workspace_owner(candidate_workspace_id) then
    raise exception 'Only the workspace owner can manage access.' using errcode = '42501';
  end if;

  if next_role not in (
    'people_administrator'::public.eglise_role,
    'people_editor'::public.eglise_role,
    'people_viewer'::public.eglise_role
  ) then
    raise exception 'Choose a valid workspace role.' using errcode = '22023';
  end if;

  select role into current_role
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

  if current_role = next_role then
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
    jsonb_build_object('from', current_role, 'to', next_role)
  );
end;
$$;

alter function public.change_workspace_invite_role(uuid, uuid, public.eglise_role) owner to postgres;

revoke all on function public.change_workspace_invite_role(uuid, uuid, public.eglise_role) from public, anon;
grant execute on function public.change_workspace_invite_role(uuid, uuid, public.eglise_role) to authenticated;

create or replace function public.claim_google_workspace_invite(
  invited_user_id uuid,
  invited_email text,
  invited_full_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitation public.workspace_invites%rowtype;
  existing_membership public.workspace_memberships%rowtype;
  normalised_email text := lower(btrim(coalesce(invited_email, '')));
  profile_name text := left(
    coalesce(
      nullif(regexp_replace(btrim(coalesce(invited_full_name, '')), '\s+', ' ', 'g'), ''),
      'Workspace member'
    ),
    120
  );
begin
  if invited_user_id is null or normalised_email = '' then
    return jsonb_build_object('status', 'no_invite');
  end if;

  select * into invitation
  from public.workspace_invites
  where email = normalised_email
    and accepted_at is null
    and revoked_at is null
    and expires_at > now()
  order by created_at desc
  limit 1
  for update;

  if not found then
    select * into existing_membership
    from public.workspace_memberships
    where user_id = invited_user_id
      and revoked_at is null
    order by created_at asc
    limit 1;

    if found then
      return jsonb_build_object(
        'status', 'already_active',
        'role', existing_membership.role,
        'workspace_id', existing_membership.workspace_id
      );
    end if;

    return jsonb_build_object('status', 'no_invite');
  end if;

  select * into existing_membership
  from public.workspace_memberships
  where workspace_id = invitation.workspace_id
    and user_id = invited_user_id
  for update;

  -- Preserve existing active members and their assigned roles without overwriting them.
  if found and existing_membership.revoked_at is null then
    insert into public.profiles (id, full_name)
    values (invited_user_id, profile_name)
    on conflict (id) do nothing;

    update public.workspace_invites
    set accepted_at = now(), accepted_by = invited_user_id
    where id = invitation.id;

    update public.workspace_invites
    set revoked_at = now(), revoked_by = invited_user_id
    where workspace_id = invitation.workspace_id
      and email = normalised_email
      and id <> invitation.id
      and accepted_at is null
      and revoked_at is null;

    return jsonb_build_object(
      'status', 'already_active',
      'role', existing_membership.role,
      'workspace_id', invitation.workspace_id
    );
  end if;

  -- Reinstate a removed member only if the owner created a new invitation after revocation.
  if found and existing_membership.revoked_at is not null then
    if invitation.created_at <= existing_membership.revoked_at then
      update public.workspace_invites
      set revoked_at = now()
      where id = invitation.id;

      return jsonb_build_object('status', 'unauthorized');
    end if;

    if invitation.role = 'owner'::public.eglise_role and exists (
      select 1
      from public.workspace_memberships active_owner
      where active_owner.workspace_id = invitation.workspace_id
        and active_owner.role = 'owner'::public.eglise_role
        and active_owner.revoked_at is null
    ) then
      return jsonb_build_object('status', 'unauthorized');
    end if;

    insert into public.profiles (id, full_name)
    values (invited_user_id, profile_name)
    on conflict (id) do nothing;

    update public.workspace_memberships
    set role = invitation.role,
        created_by = invitation.created_by,
        created_at = now(),
        revoked_at = null,
        revoked_by = null
    where workspace_id = invitation.workspace_id
      and user_id = invited_user_id;

    update public.workspace_invites
    set accepted_at = now(), accepted_by = invited_user_id
    where id = invitation.id;

    update public.workspace_invites
    set revoked_at = now(), revoked_by = invited_user_id
    where workspace_id = invitation.workspace_id
      and email = normalised_email
      and id <> invitation.id
      and accepted_at is null
      and revoked_at is null;

    insert into public.audit_events (
      workspace_id,
      actor_user_id,
      action,
      target_type,
      target_id,
      metadata
    )
    values (
      invitation.workspace_id,
      invited_user_id,
      'workspace_invite_accepted',
      'workspace_membership',
      invited_user_id,
      jsonb_build_object('provider', 'google', 'reinstated', true, 'role', invitation.role)
    );

    return jsonb_build_object(
      'status', 'reinstated',
      'role', invitation.role,
      'workspace_id', invitation.workspace_id
    );
  end if;

  if invitation.role = 'owner'::public.eglise_role and exists (
    select 1
    from public.workspace_memberships active_owner
    where active_owner.workspace_id = invitation.workspace_id
      and active_owner.role = 'owner'::public.eglise_role
      and active_owner.revoked_at is null
  ) then
    return jsonb_build_object('status', 'unauthorized');
  end if;

  insert into public.profiles (id, full_name)
  values (invited_user_id, profile_name)
  on conflict (id) do nothing;

  insert into public.workspace_memberships (workspace_id, user_id, role, created_by)
  values (invitation.workspace_id, invited_user_id, invitation.role, invitation.created_by);

  update public.workspace_invites
  set accepted_at = now(), accepted_by = invited_user_id
  where id = invitation.id;

  update public.workspace_invites
  set revoked_at = now(), revoked_by = invited_user_id
  where workspace_id = invitation.workspace_id
    and email = normalised_email
    and id <> invitation.id
    and accepted_at is null
    and revoked_at is null;

  insert into public.audit_events (
    workspace_id,
    actor_user_id,
    action,
    target_type,
    target_id,
    metadata
  )
  values (
    invitation.workspace_id,
    invited_user_id,
    'workspace_invite_accepted',
    'workspace_membership',
    invited_user_id,
    jsonb_build_object('provider', 'google', 'role', invitation.role)
  );

  return jsonb_build_object(
    'status', 'created',
    'role', invitation.role,
    'workspace_id', invitation.workspace_id
  );
end;
$$;

alter function public.claim_google_workspace_invite(uuid, text, text) owner to postgres;

revoke all on function public.claim_google_workspace_invite(uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_google_workspace_invite(uuid, text, text) to service_role;

commit;
