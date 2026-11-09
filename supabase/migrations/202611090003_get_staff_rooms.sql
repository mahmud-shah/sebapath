begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_staff_rooms(p_hospital_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  room_list jsonb;
begin
  caller_access := public.get_staff_access();

  if p_hospital_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_HOSPITAL_ID';
  end if;

  if not coalesce(
    sebapath_private.can_manage_hospital(p_hospital_id),
    false
  ) then
    raise exception using
      errcode = '42501',
      message = 'HOSPITAL_ACCESS_REQUIRED';
  end if;

  perform 1
  from public.hospitals
  where hospital_id = p_hospital_id;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'HOSPITAL_NOT_FOUND';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'room_id', room.room_id,
        'hospital_id', room.hospital_id,
        'department_id', room.department_id,
        'slug', room.slug,
        'name_bn', room.name_bn,
        'name_en', room.name_en,
        'building_name_bn', room.building_name_bn,
        'building_name_en', room.building_name_en,
        'floor_number', room.floor_number,
        'floor_label_bn', room.floor_label_bn,
        'floor_label_en', room.floor_label_en,
        'room_number', room.room_number,
        'landmark_bn', room.landmark_bn,
        'landmark_en', room.landmark_en,
        'directions_bn', room.directions_bn,
        'directions_en', room.directions_en,
        'is_active', room.is_active,
        'map_latitude', room.map_latitude,
        'map_longitude', room.map_longitude,
        'map_target_type', room.map_target_type,
        'map_verified_at', room.map_verified_at,
        'revision', room.revision
      )
      order by room.slug, room.room_id
    ),
    '[]'::jsonb
  )
  into room_list
  from public.rooms as room
  where room.hospital_id = p_hospital_id;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospital_id', p_hospital_id,
    'rooms', room_list
  );
end;
$$;

revoke all on function public.get_staff_rooms(uuid)
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_rooms(uuid)
to authenticated;

commit;