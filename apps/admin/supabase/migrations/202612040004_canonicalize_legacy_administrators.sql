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
