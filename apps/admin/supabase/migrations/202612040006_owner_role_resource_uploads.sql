begin;

-- Owners and admins may share resources; facilitators remain read-only.
create or replace function eglise_private.can_access_role_resource(
  workspace_key text,
  audience text,
  upload boolean
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select audience in ('facilitator', 'school_facilitator') and exists (
    select 1 from public.workspace_memberships membership
    where membership.user_id = auth.uid()
      and membership.revoked_at is null
      and membership.workspace_id::text = workspace_key
      and case when upload then membership.role::text in ('owner', 'admin')
        else membership.role::text in ('owner', 'admin', audience) end
  );
$$;
revoke all on function eglise_private.can_access_role_resource(text, text, boolean) from public, anon;
grant execute on function eglise_private.can_access_role_resource(text, text, boolean) to authenticated;

commit;
