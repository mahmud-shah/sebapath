begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.get_staff_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_id uuid;
  hospital_ids jsonb;
begin
  caller_id := auth.uid();

  if caller_id is null then
    raise exception using
      errcode = '42501',
      message = 'AUTHENTICATION_REQUIRED';
  end if;

  if (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception using
      errcode = '42501',
      message = 'MFA_REQUIRED';
  end if;

  if not exists (
    select 1
    from auth.users as account
    where account.id = caller_id
      and account.is_anonymous = false
      and account.email is not null
      and btrim(account.email) <> ''
      and account.email_confirmed_at is not null
      and account.email_confirmed_at <= statement_timestamp()
      and account.deleted_at is null
      and (
        account.banned_until is null
        or account.banned_until <= statement_timestamp()
      )
  ) then
    raise exception using
      errcode = '42501',
      message = 'STAFF_ACCOUNT_UNAVAILABLE';
  end if;

  if sebapath_private.is_super_admin() then
    return jsonb_build_object(
      'user_id', caller_id,
      'role', 'super-admin',
      'hospital_ids', '[]'::jsonb
    );
  end if;

  select coalesce(
    jsonb_agg(membership.hospital_id order by membership.hospital_id),
    '[]'::jsonb
  )
  into hospital_ids
  from public.hospital_admins as membership
  where membership.user_id = caller_id
    and membership.is_active = true
    and sebapath_private.is_hospital_admin(membership.hospital_id);

  return jsonb_build_object(
    'user_id', caller_id,
    'role',
      case
        when jsonb_array_length(hospital_ids) > 0 then 'hospital-admin'
        else 'none'
      end,
    'hospital_ids', hospital_ids
  );
end;
$$;

revoke all on function public.get_staff_access()
from public, anon, authenticated, service_role;

grant execute on function public.get_staff_access()
to authenticated;

commit;