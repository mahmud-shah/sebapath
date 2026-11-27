begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_hospital_admins(p_hospital_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  admin_list jsonb;
begin
  caller_access := public.get_staff_access();

  if (caller_access ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501',
      message = 'SUPER_ADMIN_REQUIRED';
  end if;

  if p_hospital_id is null then
    raise exception using
      errcode = '22023',
      message = 'INVALID_HOSPITAL_ID';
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
        'user_id', membership.user_id,
        'email', account.email,
        'is_active', membership.is_active,
        'revision', membership.revision
      )
      order by lower(account.email) nulls last, membership.user_id
    ),
    '[]'::jsonb
  )
  into admin_list
  from public.hospital_admins as membership
  join auth.users as account
    on account.id = membership.user_id
  where membership.hospital_id = p_hospital_id;

  return jsonb_build_object(
    'user_id', caller_access ->> 'user_id',
    'hospital_id', p_hospital_id,
    'admins', admin_list
  );
end;
$$;

revoke all on function public.get_hospital_admins(uuid)
from public, anon, authenticated, service_role;

grant execute on function public.get_hospital_admins(uuid)
to authenticated;

commit;
