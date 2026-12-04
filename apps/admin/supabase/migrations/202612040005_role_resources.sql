begin;

-- Only the current user's active membership is visible through this policy helper.
create schema if not exists eglise_private;
revoke all on schema eglise_private from public, anon;
grant usage on schema eglise_private to authenticated;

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
      and case when upload then membership.role::text = 'admin'
        else membership.role::text in ('owner', 'admin', audience) end
  );
$$;
revoke all on function eglise_private.can_access_role_resource(text, text, boolean) from public, anon;
grant execute on function eglise_private.can_access_role_resource(text, text, boolean) to authenticated;

-- Resource bytes and their encoded original filenames live in a private Storage bucket.
insert into storage.buckets (id, name, public, file_size_limit)
values ('role-resources', 'role-resources', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "assigned roles read workspace resources" on storage.objects;
create policy "assigned roles read workspace resources"
on storage.objects for select to authenticated
using (
  bucket_id = 'role-resources'
  and array_length(storage.foldername(name), 1) = 2
  and eglise_private.can_access_role_resource((storage.foldername(name))[1], (storage.foldername(name))[2], false)
);

drop policy if exists "assigned admins upload workspace resources" on storage.objects;
create policy "assigned admins upload workspace resources"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'role-resources'
  and array_length(storage.foldername(name), 1) = 2
  and eglise_private.can_access_role_resource((storage.foldername(name))[1], (storage.foldername(name))[2], true)
);

commit;
