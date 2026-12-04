begin;

-- This patch replaces existing routines so their owners and execute privileges are retained.
-- Stop before creating a SECURITY DEFINER routine if a prerequisite migration is missing.
do $prerequisites$
begin
  perform
    'public.change_workspace_member_role(uuid,uuid,public.eglise_role)'::regprocedure,
    'public.revoke_workspace_member(uuid,uuid)'::regprocedure,
    'public.change_workspace_invite_role(uuid,uuid,public.eglise_role)'::regprocedure;
end;
$prerequisites$;

-- A bare CURRENT_ROLE expression resolves to the PostgreSQL role name, not the workspace role.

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

  if next_role not in (
    'people_administrator'::public.eglise_role,
    'people_editor'::public.eglise_role,
    'people_viewer'::public.eglise_role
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

create or replace function public.revoke_workspace_member(
  candidate_workspace_id uuid,
  candidate_user_id uuid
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
    raise exception 'The workspace Owner cannot be removed here.' using errcode = '42501';
  end if;

  update public.workspace_memberships
  set revoked_at = now(), revoked_by = (select auth.uid())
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
    'workspace_member_revoked',
    'workspace_membership',
    candidate_user_id,
    jsonb_build_object('role', previous_access_role)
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

  if next_role not in (
    'people_administrator'::public.eglise_role,
    'people_editor'::public.eglise_role,
    'people_viewer'::public.eglise_role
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

commit;
