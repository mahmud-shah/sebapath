-- Removes every hospital marked as demonstration data, with its departments,
-- rooms, tests, checklist items, notices, broker reports, admin assignments
-- and staff invites. Staff accounts and audit logs are kept.

do $$
declare
  demonstration_hospital_ids uuid[];
begin
  if current_user <> 'postgres' then
    raise exception 'Run this script as postgres.';
  end if;

  select coalesce(array_agg(hospital_id), '{}')
  into demonstration_hospital_ids
  from public.hospitals
  where is_demo;

  if cardinality(demonstration_hospital_ids) = 0 then
    raise exception 'No hospital is marked as demonstration data.';
  end if;

  delete from sebapath_private.staff_invites
  where hospital_id = any (demonstration_hospital_ids);

  delete from public.hospital_admins
  where hospital_id = any (demonstration_hospital_ids);

  delete from public.broker_reports
  where hospital_id = any (demonstration_hospital_ids);

  delete from public.notices
  where hospital_id = any (demonstration_hospital_ids);

  delete from public.tests
  where hospital_id = any (demonstration_hospital_ids);

  delete from public.checklist_items
  where hospital_id = any (demonstration_hospital_ids);

  delete from public.rooms
  where hospital_id = any (demonstration_hospital_ids);

  delete from public.departments
  where hospital_id = any (demonstration_hospital_ids);

  delete from public.hospitals
  where hospital_id = any (demonstration_hospital_ids);
end;
$$;

select hospital_id, name_en, is_demo, is_active
from public.hospitals
order by name_en;
