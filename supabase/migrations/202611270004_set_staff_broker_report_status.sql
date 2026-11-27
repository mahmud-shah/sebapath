begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.broker_report_audit_log (
  event_id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  hospital_id uuid not null,
  report_id uuid not null,
  previous_status text not null,
  next_status text not null,
  previous_revision bigint not null,
  next_revision bigint not null,
  occurred_at timestamptz not null default clock_timestamp(),

  constraint broker_report_audit_transition_valid check (
    next_status <> previous_status
    and next_revision = previous_revision + 1
  )
);

create index broker_report_audit_report_time_idx
on sebapath_private.broker_report_audit_log (report_id, occurred_at desc);

alter table sebapath_private.broker_report_audit_log enable row level security;

revoke all on table sebapath_private.broker_report_audit_log
from public, anon, authenticated, service_role;

create function public.set_staff_broker_report_status(
  p_hospital_id uuid,
  p_report_id uuid,
  p_status text,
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
  actor_id uuid;
  previous_report public.broker_reports%rowtype;
  saved_report public.broker_reports%rowtype;
begin
  perform public.get_staff_access();

  if p_hospital_id is null
    or p_report_id is null
    or p_status is null
    or p_status not in ('new', 'reviewed', 'closed')
    or p_expected_revision is null
    or p_expected_revision not between 0 and 9007199254740991
  then
    raise exception using
      errcode = '22023', message = 'INVALID_REPORT_CHANGE';
  end if;

  if not sebapath_private.can_manage_hospital(p_hospital_id) then
    raise exception using
      errcode = '42501', message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  -- Serialize with staff role changes and other staff saves.
  update sebapath_private.admin_role_lock
  set revision = revision + 1
  where singleton = true;

  if not found then
    raise exception using
      errcode = '55000', message = 'ROLE_LOCK_UNAVAILABLE';
  end if;

  actor_id := auth.uid();

  perform 1
  from auth.users
  where id = actor_id
  for share;

  perform public.get_staff_access();

  -- The caller may have been revoked while waiting for the lock.
  if not sebapath_private.can_manage_hospital(p_hospital_id) then
    raise exception using
      errcode = '42501', message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  select *
  into previous_report
  from public.broker_reports
  where report_id = p_report_id
    and hospital_id = p_hospital_id
  for update;

  if not found then
    raise exception using
      errcode = '22023', message = 'REPORT_NOT_FOUND';
  end if;

  if previous_report.revision <> p_expected_revision then
    raise exception using
      errcode = 'P0001', message = 'REPORT_CHANGE_CONFLICT';
  end if;

  if previous_report.status = p_status then
    saved_report := previous_report;
  else
    if previous_report.revision >= 9007199254740991 then
      raise exception using
        errcode = '22023', message = 'REPORT_REVISION_LIMIT';
    end if;

    update public.broker_reports
    set status = p_status
    where report_id = p_report_id
      and hospital_id = p_hospital_id
    returning * into saved_report;

    insert into sebapath_private.broker_report_audit_log (
      actor_user_id, hospital_id, report_id,
      previous_status, next_status, previous_revision, next_revision
    )
    values (
      actor_id, p_hospital_id, p_report_id,
      previous_report.status, saved_report.status,
      previous_report.revision, saved_report.revision
    );
  end if;

  return jsonb_build_object(
    'report_id', saved_report.report_id,
    'hospital_id', saved_report.hospital_id,
    'status', saved_report.status,
    'revision', saved_report.revision
  );
end;
$$;

revoke all on function public.set_staff_broker_report_status(uuid, uuid, text, bigint)
from public, anon, authenticated, service_role;

grant execute on function public.set_staff_broker_report_status(uuid, uuid, text, bigint)
to authenticated;

drop policy broker_reports_admin_update on public.broker_reports;

revoke insert, update, delete, truncate on table public.broker_reports
from public, anon, authenticated;

-- Explicitly remove any column-level write grants too.
do $$
declare
  column_list text;
  role_name text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum)
  into column_list
  from pg_catalog.pg_attribute
  where attrelid = 'public.broker_reports'::regclass
    and attnum > 0
    and not attisdropped;

  execute format(
    'revoke insert (%s), update (%s) on table public.broker_reports
     from public, anon, authenticated',
    column_list,
    column_list
  );

  foreach role_name in array array['anon', 'authenticated'] loop
    if has_any_column_privilege(role_name, 'public.broker_reports', 'INSERT')
      or has_any_column_privilege(role_name, 'public.broker_reports', 'UPDATE')
      or has_table_privilege(role_name, 'public.broker_reports', 'DELETE')
      or has_table_privilege(role_name, 'public.broker_reports', 'TRUNCATE')
    then
      raise exception 'Direct report writes remain enabled for %.', role_name;
    end if;
  end loop;
end;
$$;

commit;
