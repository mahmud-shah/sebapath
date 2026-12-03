begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

alter table public.broker_reports
  add column place text,
  add constraint broker_reports_place_valid check (
    place in (
      'main_gate',
      'ticket_counter',
      'payment_counter',
      'pharmacy',
      'corridor',
      'outside_hospital'
    )
  ),
  add constraint broker_reports_single_location check (
    room_id is null or place is null
  );

drop function public.submit_broker_report(uuid, text, uuid);

create function public.submit_broker_report(
  p_hospital_id uuid,
  p_category text,
  p_room_id uuid default null,
  p_place text default null
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
set lock_timeout = '3s'
as $$
declare
  v_report_id uuid;
  v_now timestamptz;
  v_recent_count bigint;
  v_submission_limit constant integer := 60;
  v_submission_window constant interval := interval '1 minute';
begin
  if p_hospital_id is null then
    raise exception using
      errcode = '22023', message = 'INVALID_HOSPITAL_ID';
  end if;

  if p_category is null or p_category not in (
    'broker_solicitation',
    'overcharging',
    'unofficial_payment'
  ) then
    raise exception using
      errcode = '22023', message = 'INVALID_REPORT_CATEGORY';
  end if;

  if (p_room_id is not null and p_place is not null)
    or p_place not in (
      'main_gate',
      'ticket_counter',
      'payment_counter',
      'pharmacy',
      'corridor',
      'outside_hospital'
    )
  then
    raise exception using
      errcode = '22023', message = 'INVALID_REPORT_LOCATION';
  end if;

  perform hospital_id
  from public.hospitals
  where hospital_id = p_hospital_id
    and is_active
  for no key update;

  if not found then
    raise exception using
      errcode = 'P0002', message = 'HOSPITAL_NOT_FOUND';
  end if;

  if p_room_id is not null then
    perform room_id
    from public.rooms
    where hospital_id = p_hospital_id
      and room_id = p_room_id
      and is_active
    for share;

    if not found then
      raise exception using
        errcode = '22023', message = 'REPORT_ROOM_UNAVAILABLE';
    end if;
  end if;

  v_now := pg_catalog.clock_timestamp();

  select count(*)
  into v_recent_count
  from public.broker_reports
  where hospital_id = p_hospital_id
    and created_at >= v_now - v_submission_window;

  if v_recent_count >= v_submission_limit then
    raise exception using
      errcode = 'P0001', message = 'REPORT_RATE_LIMITED';
  end if;

  insert into public.broker_reports as inserted_report (
    hospital_id,
    room_id,
    place,
    category,
    status,
    created_at,
    updated_at
  )
  values (
    p_hospital_id,
    p_room_id,
    p_place,
    p_category,
    'new',
    v_now,
    v_now
  )
  returning inserted_report.report_id into v_report_id;

  return v_report_id;
end;
$$;

revoke all on function public.submit_broker_report(uuid, text, uuid, text)
from public, anon, authenticated, service_role;

grant execute on function public.submit_broker_report(uuid, text, uuid, text)
to service_role;

create or replace function public.get_staff_broker_reports(
  p_hospital_id uuid,
  p_status text,
  p_before_created_at timestamptz,
  p_before_report_id uuid,
  p_limit integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  report_page jsonb;
  page_size integer;
  has_more boolean;
  status_counts jsonb;
begin
  caller_access := public.get_staff_access();

  if p_hospital_id is null then
    raise exception using
      errcode = '22023', message = 'INVALID_HOSPITAL_ID';
  end if;

  if not coalesce(sebapath_private.can_manage_hospital(p_hospital_id), false) then
    raise exception using
      errcode = '42501', message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  perform 1
  from public.hospitals
  where hospital_id = p_hospital_id;

  if not found then
    raise exception using
      errcode = '22023', message = 'HOSPITAL_NOT_FOUND';
  end if;

  if (p_status is not null and p_status not in ('new', 'reviewed', 'closed'))
    or (p_before_created_at is null) <> (p_before_report_id is null)
    or p_limit is null
    or p_limit not between 1 and 100
  then
    raise exception using
      errcode = '22023', message = 'INVALID_REPORT_QUERY';
  end if;

  with page as (
    select
      report.report_id,
      report.room_id,
      room.name_bn as room_name_bn,
      room.name_en as room_name_en,
      room.room_number,
      report.place,
      report.category,
      report.status,
      report.created_at,
      report.revision
    from public.broker_reports as report
    left join public.rooms as room
      on room.hospital_id = report.hospital_id
      and room.room_id = report.room_id
    where report.hospital_id = p_hospital_id
      and (p_status is null or report.status = p_status)
      and (
        p_before_created_at is null
        or (report.created_at, report.report_id) < (p_before_created_at, p_before_report_id)
      )
    order by report.created_at desc, report.report_id desc
    limit p_limit + 1
  ),
  numbered as (
    select page.*, row_number() over (
      order by page.created_at desc, page.report_id desc
    ) as position
    from page
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'report_id', numbered.report_id,
          'room_id', numbered.room_id,
          'room_name_bn', numbered.room_name_bn,
          'room_name_en', numbered.room_name_en,
          'room_number', numbered.room_number,
          'place', numbered.place,
          'category', numbered.category,
          'status', numbered.status,
          'created_at', numbered.created_at,
          'revision', numbered.revision
        )
        order by numbered.position
      ) filter (where numbered.position <= p_limit),
      '[]'::jsonb
    ),
    count(*)
  into report_page, page_size
  from numbered;

  has_more := page_size > p_limit;

  select jsonb_build_object(
    'new', count(*) filter (where report.status = 'new'),
    'reviewed', count(*) filter (where report.status = 'reviewed'),
    'closed', count(*) filter (where report.status = 'closed')
  )
  into status_counts
  from public.broker_reports as report
  where report.hospital_id = p_hospital_id;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospital_id', p_hospital_id,
    'reports', report_page,
    'has_more', has_more,
    'counts', status_counts
  );
end;
$$;

commit;
