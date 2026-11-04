begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.department_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  department_id uuid not null,
  previous_value jsonb,
  next_value jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);

create index department_audit_hospital_time_idx
on sebapath_private.department_audit_log (hospital_id, occurred_at desc);

create index department_audit_department_time_idx
on sebapath_private.department_audit_log (department_id, occurred_at desc);

alter table sebapath_private.department_audit_log enable row level security;

revoke all on table sebapath_private.department_audit_log
from public, anon, authenticated, service_role;

create function public.save_staff_department(
  p_hospital_id uuid,
  p_department_id uuid,
  p_slug text,
  p_name_bn text,
  p_name_en text,
  p_is_active boolean,
  p_expected_revision bigint
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  caller_access jsonb;
  actor_id uuid;
  previous_department public.departments%rowtype;
  saved_department public.departments%rowtype;
  previous_value jsonb;
  next_value jsonb;
  violated_constraint text;
begin
  caller_access := public.get_staff_access();

  if p_hospital_id is null
    or p_slug is null
    or char_length(p_slug) not between 2 and 80
    or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or p_name_bn is null
    or char_length(btrim(p_name_bn)) not between 1 and 160
    or p_name_en is null
    or char_length(btrim(p_name_en)) not between 1 and 160
    or p_is_active is null
    or (p_department_id is null and p_expected_revision is not null)
    or (
      p_department_id is not null
      and (
        p_expected_revision is null
        or p_expected_revision not between 0 and 9007199254740991
      )
    )
  then
    raise exception using errcode = '22023', message = 'INVALID_DEPARTMENT_CHANGE';
  end if;

  if not sebapath_private.can_manage_hospital(p_hospital_id) then
    raise exception using errcode = '42501', message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  -- Role revocations and department saves use the same serialization point.
  update sebapath_private.admin_role_lock
  set revision = revision + 1
  where singleton = true;

  if not found then
    raise exception using errcode = '55000', message = 'ROLE_LOCK_UNAVAILABLE';
  end if;

  actor_id := auth.uid();

  -- Hold account eligibility stable until the save finishes.
  perform 1 from auth.users where id = actor_id for share;

  caller_access := public.get_staff_access();

  if not sebapath_private.can_manage_hospital(p_hospital_id) then
    raise exception using errcode = '42501', message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  perform 1 from public.hospitals
  where hospital_id = p_hospital_id
  for key share;

  if not found then
    raise exception using errcode = '22023', message = 'HOSPITAL_NOT_FOUND';
  end if;

  if p_department_id is not null then
    select * into previous_department
    from public.departments
    where department_id = p_department_id
      and hospital_id = p_hospital_id
    for update;

    if not found then
      raise exception using errcode = '22023', message = 'DEPARTMENT_NOT_FOUND';
    end if;

    if previous_department.revision <> p_expected_revision then
      raise exception using errcode = 'P0001', message = 'DEPARTMENT_CHANGE_CONFLICT';
    end if;

    previous_value := jsonb_build_object(
      'department_id', previous_department.department_id,
      'hospital_id', previous_department.hospital_id,
      'slug', previous_department.slug,
      'name_bn', previous_department.name_bn,
      'name_en', previous_department.name_en,
      'is_active', previous_department.is_active,
      'revision', previous_department.revision
    );

    if previous_department.slug = p_slug
      and previous_department.name_bn = btrim(p_name_bn)
      and previous_department.name_en = btrim(p_name_en)
      and previous_department.is_active = p_is_active
    then
      return previous_value;
    end if;

    if previous_department.revision >= 9007199254740991 then
      raise exception using errcode = '22023', message = 'DEPARTMENT_REVISION_LIMIT';
    end if;
  end if;

  begin
    if p_department_id is null then
      insert into public.departments (
        hospital_id, slug, name_bn, name_en, is_active
      )
      values (
        p_hospital_id, p_slug, btrim(p_name_bn), btrim(p_name_en), p_is_active
      )
      returning * into saved_department;
    else
      update public.departments
      set slug = p_slug,
          name_bn = btrim(p_name_bn),
          name_en = btrim(p_name_en),
          is_active = p_is_active
      where department_id = p_department_id
        and hospital_id = p_hospital_id
      returning * into saved_department;
    end if;
  exception
    when unique_violation then
      get stacked diagnostics violated_constraint = constraint_name;
      if violated_constraint = 'departments_hospital_slug_unique' then
        raise exception using errcode = 'P0001', message = 'DEPARTMENT_SLUG_CONFLICT';
      end if;
      raise;
  end;

  next_value := jsonb_build_object(
    'department_id', saved_department.department_id,
    'hospital_id', saved_department.hospital_id,
    'slug', saved_department.slug,
    'name_bn', saved_department.name_bn,
    'name_en', saved_department.name_en,
    'is_active', saved_department.is_active,
    'revision', saved_department.revision
  );

  insert into sebapath_private.department_audit_log (
    actor_user_id, hospital_id, department_id, previous_value, next_value
  )
  values (
    actor_id, p_hospital_id, saved_department.department_id, previous_value, next_value
  );

  return next_value;
end;
$$;

revoke all on function public.save_staff_department(uuid, uuid, text, text, text, boolean, bigint)
from public, anon, authenticated, service_role;

grant execute on function public.save_staff_department(uuid, uuid, text, text, text, boolean, bigint)
to authenticated;

revoke insert, update, delete, truncate on table public.departments
from public, anon, authenticated;

do $$
begin
  if has_any_column_privilege('authenticated', 'public.departments', 'INSERT')
    or has_any_column_privilege('authenticated', 'public.departments', 'UPDATE')
    or has_table_privilege('authenticated', 'public.departments', 'DELETE')
    or has_table_privilege('authenticated', 'public.departments', 'TRUNCATE')
  then
    raise exception 'Direct authenticated department writes remain enabled.';
  end if;
end;
$$;

commit;
