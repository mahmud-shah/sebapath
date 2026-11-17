begin;

do $$
declare
  target record;
  scenario record;
  affected integer;
  rejected boolean;
  column_name text;
begin
  for target in
    select *
    from (
      values
        (
          'hospitals'::text,
          'hospital_id'::text,
          '10000000-0000-4000-8000-000000000001'::uuid,
          'hospital'::text
        ),
        (
          'rooms'::text,
          'room_id'::text,
          '30000000-0000-4000-8000-000000000001'::uuid,
          'building'::text
        )
    ) as targets(table_name, id_column, row_id, valid_type)
  loop
    execute format(
      'update public.%I
       set map_latitude = null,
           map_longitude = null,
           map_target_type = null,
           map_verified_at = null
       where %I = $1',
      target.table_name,
      target.id_column
    )
    using target.row_id;

    get diagnostics affected = row_count;

    if affected <> 1 then
      raise exception 'Missing demo fixture in %', target.table_name;
    end if;

    execute format(
      'update public.%I
       set map_latitude = 0,
           map_longitude = 0,
           map_target_type = $1,
           map_verified_at = statement_timestamp()
       where %I = $2',
      target.table_name,
      target.id_column
    )
    using target.valid_type, target.row_id;

    execute format(
      'update public.%I
       set map_target_type = ''entrance''
       where %I = $1',
      target.table_name,
      target.id_column
    )
    using target.row_id;

    for scenario in
      select *
      from (
        values
          (
            'missing latitude',
            null::numeric,
            0::numeric,
            target.valid_type,
            statement_timestamp()
          ),
          (
            'missing longitude',
            0::numeric,
            null::numeric,
            target.valid_type,
            statement_timestamp()
          ),
          (
            'missing destination type',
            0::numeric,
            0::numeric,
            null::text,
            statement_timestamp()
          ),
          (
            'missing verification date',
            0::numeric,
            0::numeric,
            target.valid_type,
            null::timestamptz
          ),
          (
            'latitude too high',
            91::numeric,
            0::numeric,
            target.valid_type,
            statement_timestamp()
          ),
          (
            'latitude too low',
            -91::numeric,
            0::numeric,
            target.valid_type,
            statement_timestamp()
          ),
          (
            'longitude too high',
            0::numeric,
            181::numeric,
            target.valid_type,
            statement_timestamp()
          ),
          (
            'longitude too low',
            0::numeric,
            -181::numeric,
            target.valid_type,
            statement_timestamp()
          ),
          (
            'unsupported destination type',
            0::numeric,
            0::numeric,
            'room'::text,
            statement_timestamp()
          ),
          (
            'invalid numeric latitude',
            'NaN'::numeric,
            0::numeric,
            target.valid_type,
            statement_timestamp()
          ),
          (
            'infinite verification date',
            0::numeric,
            0::numeric,
            target.valid_type,
            'infinity'::timestamptz
          )
      ) as cases(label, latitude, longitude, destination_type, verified_at)
    loop
      rejected := false;

      begin
        execute format(
          'update public.%I
           set map_latitude = $1,
               map_longitude = $2,
               map_target_type = $3,
               map_verified_at = $4
           where %I = $5',
          target.table_name,
          target.id_column
        )
        using
          scenario.latitude,
          scenario.longitude,
          scenario.destination_type,
          scenario.verified_at,
          target.row_id;
      exception
        when check_violation then
          rejected := true;
      end;

      if not rejected then
        raise exception 'FAIL: % accepted %',
          target.table_name,
          scenario.label;
      end if;
    end loop;

    foreach column_name in array array[
      'map_latitude',
      'map_longitude',
      'map_target_type',
      'map_verified_at'
    ]
    loop
      if not has_column_privilege(
        'anon',
        format('public.%I', target.table_name),
        column_name,
        'SELECT'
      ) then
        raise exception 'FAIL: anonymous map read permission missing';
      end if;

      if has_column_privilege(
        'anon',
        format('public.%I', target.table_name),
        column_name,
        'UPDATE'
      ) then
        raise exception 'FAIL: anonymous map update permission exists';
      end if;

      if target.table_name = 'rooms'
        and has_column_privilege(
          'authenticated',
          'public.rooms',
          column_name,
          'UPDATE'
        )
      then
        raise exception 'FAIL: room map columns are writable outside save_staff_room';
      end if;

      if target.table_name = 'hospitals'
        and has_column_privilege(
          'authenticated',
          'public.hospitals',
          column_name,
          'UPDATE'
        )
      then
        raise exception 'FAIL: hospital update permissions were expanded';
      end if;
    end loop;
  end loop;

  if has_column_privilege(
    'authenticated',
    'public.rooms',
    'hospital_id',
    'UPDATE'
  ) then
    raise exception 'FAIL: room hospital reassignment is permitted';
  end if;
end;
$$;

set local role anon;

select
  hospital_id,
  map_latitude,
  map_longitude,
  map_target_type,
  map_verified_at
from public.hospitals
where hospital_id = '10000000-0000-4000-8000-000000000001';

select
  room_id,
  map_latitude,
  map_longitude,
  map_target_type,
  map_verified_at
from public.rooms
where room_id = '30000000-0000-4000-8000-000000000001';

reset role;

update public.hospitals
set is_active = false
where hospital_id = '10000000-0000-4000-8000-000000000001';

set local role anon;

do $$
begin
  if exists (
    select 1
    from public.hospitals
    where hospital_id = '10000000-0000-4000-8000-000000000001'
  ) then
    raise exception 'FAIL: inactive hospital is publicly visible';
  end if;

  if exists (
    select 1
    from public.rooms
    where room_id = '30000000-0000-4000-8000-000000000001'
  ) then
    raise exception 'FAIL: room of inactive hospital is publicly visible';
  end if;
end;
$$;

reset role;

rollback;

select 'PASS: map destination constraints and access checks' as result;