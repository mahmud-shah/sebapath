begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function public.find_staff_user_by_email(p_email text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_access jsonb;
  normalized_email text;
  match_count integer;
  matched_user_id uuid;
begin
  caller_access := public.get_staff_access();

  if (caller_access ->> 'role') is distinct from 'super-admin' then
    raise exception using
      errcode = '42501',
      message = 'SUPER_ADMIN_REQUIRED';
  end if;

  normalized_email := lower(btrim(p_email));

  if normalized_email is null
    or char_length(normalized_email) not between 3 and 320
    or normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+$'
  then
    raise exception using
      errcode = '22023',
      message = 'INVALID_EMAIL';
  end if;

  select count(*), min(account.id::text)::uuid
  into match_count, matched_user_id
  from auth.users as account
  where lower(account.email) = normalized_email
    and account.is_anonymous = false
    and account.deleted_at is null;

  -- An email shared by several accounts must not silently pick one.
  if match_count > 1 then
    raise exception using
      errcode = '22023',
      message = 'STAFF_EMAIL_AMBIGUOUS';
  end if;

  return jsonb_build_object(
    'email', normalized_email,
    'user_id', matched_user_id
  );
end;
$$;

revoke all on function public.find_staff_user_by_email(text)
from public, anon, authenticated, service_role;

grant execute on function public.find_staff_user_by_email(text)
to authenticated;

commit;
