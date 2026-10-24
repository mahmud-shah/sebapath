begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create function sebapath_private.can_manage_hospital(
  p_hospital_id uuid
)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p_hospital_id is not null
    and (
      sebapath_private.is_super_admin()
      or sebapath_private.is_hospital_admin(p_hospital_id)
    );
$$;

revoke all on function
  sebapath_private.can_manage_hospital(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  sebapath_private.can_manage_hospital(uuid)
to authenticated;

alter policy hospitals_admin_read
on public.hospitals
using (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy departments_admin_manage
on public.departments
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy rooms_admin_manage
on public.rooms
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy tests_admin_manage
on public.tests
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy test_aliases_admin_manage
on public.test_aliases
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy test_preparations_admin_manage
on public.test_preparations
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy checklist_items_admin_manage
on public.checklist_items
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy test_checklist_items_admin_manage
on public.test_checklist_items
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy notices_admin_manage
on public.notices
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy broker_reports_admin_read
on public.broker_reports
using (
  sebapath_private.can_manage_hospital(hospital_id)
);

alter policy broker_reports_admin_update
on public.broker_reports
using (
  sebapath_private.can_manage_hospital(hospital_id)
)
with check (
  sebapath_private.can_manage_hospital(hospital_id)
);

commit;