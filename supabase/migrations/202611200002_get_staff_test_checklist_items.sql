begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_staff_test_checklist_items(
  p_hospital_id uuid,
  p_test_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
begin
  caller_access := public.get_staff_access();

  if p_hospital_id is null or p_test_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_TEST_CHECKLIST_ITEMS_QUERY';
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

  perform 1
  from public.tests
  where test_id = p_test_id
    and hospital_id = p_hospital_id;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'TEST_NOT_FOUND';
  end if;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospital_id', p_hospital_id,
    'test_id', p_test_id,
    'items', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'item_id', item.item_id,
            'slug', item.slug,
            'name_bn', item.name_bn,
            'name_en', item.name_en,
            'is_active', item.is_active,
            'linked', exists (
              select 1
              from public.test_checklist_items as link
              where link.hospital_id = p_hospital_id
                and link.test_id = p_test_id
                and link.item_id = item.item_id
            )
          )
          order by item.slug, item.item_id
        ),
        '[]'::jsonb
      )
      from public.checklist_items as item
      where item.hospital_id = p_hospital_id
    )
  );
end;
$$;

revoke all on function public.get_staff_test_checklist_items(uuid, uuid)
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_test_checklist_items(uuid, uuid)
to authenticated;

commit;
