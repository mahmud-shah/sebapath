begin;

create or replace function sebapath_private.is_hospital_admin(
  p_hospital_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
    and exists (
      select 1
      from public.hospital_admins as membership
      where membership.hospital_id = p_hospital_id
        and membership.user_id = (select auth.uid())
        and membership.is_active = true
    );
$$;

revoke all on function
  sebapath_private.is_hospital_admin(uuid)
from public, anon, authenticated;

grant execute on function
  sebapath_private.is_hospital_admin(uuid)
to authenticated;

commit;