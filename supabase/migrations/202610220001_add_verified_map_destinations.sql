begin;

alter table public.hospitals
  add column map_latitude numeric(9, 6),
  add column map_longitude numeric(10, 6),
  add column map_target_type text,
  add column map_verified_at timestamptz,
  add constraint hospitals_map_destination_valid check (
    (
      map_latitude is null
      and map_longitude is null
      and map_target_type is null
      and map_verified_at is null
    )
    or (
      map_latitude is not null
      and map_longitude is not null
      and map_target_type is not null
      and map_verified_at is not null
      and map_latitude between -90 and 90
      and map_longitude between -180 and 180
      and map_target_type in ('hospital', 'entrance')
      and isfinite(map_verified_at)
    )
  );

alter table public.rooms
  add column map_latitude numeric(9, 6),
  add column map_longitude numeric(10, 6),
  add column map_target_type text,
  add column map_verified_at timestamptz,
  add constraint rooms_map_destination_valid check (
    (
      map_latitude is null
      and map_longitude is null
      and map_target_type is null
      and map_verified_at is null
    )
    or (
      map_latitude is not null
      and map_longitude is not null
      and map_target_type is not null
      and map_verified_at is not null
      and map_latitude between -90 and 90
      and map_longitude between -180 and 180
      and map_target_type in ('building', 'entrance')
      and isfinite(map_verified_at)
    )
  );

grant update (
  map_latitude,
  map_longitude,
  map_target_type,
  map_verified_at
)
on public.rooms
to authenticated;

commit;