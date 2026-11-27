begin;

create table public.workspace_people (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  person_id text not null check (char_length(person_id) between 1 and 160),
  person jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, person_id)
);

create table public.workspace_people_versions (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  version bigint not null default 0 check (version >= 0)
);

create table public.workspace_study_registers (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  register jsonb not null default '{"classes":[]}'::jsonb,
  version bigint not null default 0 check (version >= 0),
  updated_at timestamptz not null default now()
);

alter table public.workspace_people enable row level security;
alter table public.workspace_people_versions enable row level security;
alter table public.workspace_study_registers enable row level security;
revoke all on public.workspace_people, public.workspace_people_versions, public.workspace_study_registers from public, anon, authenticated;

create or replace function public.assert_workspace_capability(candidate_workspace_id uuid, actor_user_id uuid, requested_capability text)
returns public.eglise_role language plpgsql security definer set search_path = '' as $$
declare active_role public.eglise_role;
begin
  if candidate_workspace_id is null or actor_user_id is null or requested_capability is null then
    raise exception 'Invalid workspace capability request.' using errcode = '22023';
  end if;

  select role into active_role from public.workspace_memberships
  where workspace_id = candidate_workspace_id and user_id = actor_user_id and revoked_at is null
  for update;

  if not found then raise exception 'Your workspace access is not available.' using errcode = '42501'; end if;
  if requested_capability not in ('edit', 'import', 'manage_records', 'manage_membership') then
    raise exception 'Unsupported people capability.' using errcode = '22023';
  end if;
  if active_role not in ('owner', 'people_administrator', 'people_editor') then
    raise exception 'You do not have permission to change people.' using errcode = '42501';
  end if;
  if requested_capability in ('import', 'manage_records', 'manage_membership') and active_role not in ('owner', 'people_administrator') then
    raise exception 'You do not have permission for that people action.' using errcode = '42501';
  end if;
  return active_role;
end $$;

create or replace function public.read_workspace_people(candidate_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform public.assert_active_feedback_member(candidate_workspace_id);
  select jsonb_build_object('people', coalesce(jsonb_agg(person order by person_id), '[]'::jsonb), 'version', coalesce((select version from public.workspace_people_versions where workspace_id = candidate_workspace_id), 0)) into result from public.workspace_people where workspace_id = candidate_workspace_id;
  return result;
end $$;

create or replace function public.read_workspace_study(candidate_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare active_role public.eglise_role;
begin
  active_role := public.assert_active_feedback_member(candidate_workspace_id);
  if active_role not in ('owner', 'people_administrator') then raise exception 'You do not have permission to view study classes.' using errcode = '42501'; end if;
  return coalesce((select jsonb_build_object('register', register, 'version', version) from public.workspace_study_registers where workspace_id = candidate_workspace_id), '{"register":{"classes":[]},"version":0}'::jsonb);
end $$;

create or replace function public.save_workspace_people(candidate_workspace_id uuid, actor_user_id uuid, expected_people_version bigint, changed_people jsonb, requested_capability text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_version bigint;
declare item jsonb;
declare person_key text;
begin
  perform public.assert_workspace_capability(candidate_workspace_id, actor_user_id, requested_capability);
  if expected_people_version is null or expected_people_version < 0 then
    raise exception 'Invalid people version.' using errcode = '22023';
  end if;
  if jsonb_typeof(changed_people) <> 'array' then raise exception 'People changes must be an array.' using errcode = '22023'; end if;
  insert into public.workspace_people_versions(workspace_id) values(candidate_workspace_id) on conflict do nothing;
  select version into current_version from public.workspace_people_versions where workspace_id = candidate_workspace_id for update;
  if current_version <> expected_people_version then raise exception 'People records changed. Refresh and try again.' using errcode = '40001'; end if;
  for item in select value from jsonb_array_elements(changed_people) loop
    if jsonb_typeof(item) <> 'object' then raise exception 'Invalid person record.' using errcode = '22023'; end if;
    person_key := item->>'id';
    if person_key is null or btrim(person_key) = '' or char_length(person_key) > 160 then raise exception 'Invalid person record.' using errcode = '22023'; end if;
    insert into public.workspace_people(workspace_id, person_id, person, updated_at) values(candidate_workspace_id, person_key, item, now()) on conflict (workspace_id, person_id) do update set person = excluded.person, updated_at = now();
  end loop;
  update public.workspace_people_versions set version = version + 1 where workspace_id = candidate_workspace_id returning version into current_version;
  insert into public.audit_events (workspace_id, actor_user_id, action, target_type, metadata)
  values (candidate_workspace_id, actor_user_id, 'people_directory_changed', 'workspace_people', jsonb_build_object('capability', requested_capability, 'changed_count', jsonb_array_length(changed_people)));
  return jsonb_build_object(
    'people', coalesce((select jsonb_agg(person order by person_id) from public.workspace_people where workspace_id = candidate_workspace_id), '[]'::jsonb),
    'version', current_version
  );
end $$;

create or replace function public.save_workspace_study(candidate_workspace_id uuid, actor_user_id uuid, expected_study_version bigint, expected_people_version bigint, study_register jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare role_value public.eglise_role; people_version bigint; current_version bigint; class_item jsonb;
begin
  role_value := public.assert_workspace_capability(candidate_workspace_id, actor_user_id, 'manage_records');
  if expected_study_version is null or expected_study_version < 0 or expected_people_version is null or expected_people_version < 0 then
    raise exception 'Invalid workspace version.' using errcode = '22023';
  end if;
  if jsonb_typeof(study_register) <> 'object' or jsonb_typeof(study_register->'classes') <> 'array' then raise exception 'Invalid study register.' using errcode = '22023'; end if;
  for class_item in select value from jsonb_array_elements(study_register->'classes') loop
    if jsonb_typeof(class_item) <> 'object' or class_item->>'id' is null or btrim(class_item->>'id') = '' then
      raise exception 'Invalid study class.' using errcode = '22023';
    end if;
  end loop;
  insert into public.workspace_people_versions(workspace_id) values(candidate_workspace_id) on conflict do nothing;
  select version into people_version from public.workspace_people_versions where workspace_id = candidate_workspace_id for update;
  if people_version <> expected_people_version then raise exception 'People records changed. Refresh and try again.' using errcode = '40001'; end if;
  insert into public.workspace_study_registers(workspace_id) values(candidate_workspace_id) on conflict do nothing;
  select version into current_version from public.workspace_study_registers where workspace_id = candidate_workspace_id for update;
  if current_version <> expected_study_version then raise exception 'Study classes changed. Refresh and try again.' using errcode = '40001'; end if;
  update public.workspace_study_registers set register = study_register, version = version + 1, updated_at = now() where workspace_id = candidate_workspace_id returning version into current_version;
  insert into public.audit_events (workspace_id, actor_user_id, action, target_type, metadata)
  values (candidate_workspace_id, actor_user_id, 'study_register_changed', 'workspace_study', jsonb_build_object('class_count', jsonb_array_length(study_register->'classes')));
  return jsonb_build_object('register', study_register, 'version', current_version);
end $$;

revoke all on function public.assert_workspace_capability(uuid, uuid, text), public.read_workspace_people(uuid), public.read_workspace_study(uuid), public.save_workspace_people(uuid, uuid, bigint, jsonb, text), public.save_workspace_study(uuid, uuid, bigint, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.read_workspace_people(uuid), public.read_workspace_study(uuid) to authenticated;
grant execute on function public.save_workspace_people(uuid, uuid, bigint, jsonb, text), public.save_workspace_study(uuid, uuid, bigint, bigint, jsonb) to service_role;
commit;
