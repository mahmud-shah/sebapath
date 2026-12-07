-- Removes every hospital marked as demonstration data, with its departments,
-- rooms, tests, checklist items, notices, broker reports, admin assignments
-- and staff invites. Staff accounts and audit logs are kept.

begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this script as postgres.';
  end if;
end;
$$;

create temporary table demonstration_hospitals on commit drop as
select hospital_id
from public.hospitals
where is_demo;

do $$
begin
  if not exists (select 1 from demonstration_hospitals) then
    raise exception 'No hospital is marked as demonstration data.';
  end if;
end;
$$;

delete from sebapath_private.staff_invites
where hospital_id in (select hospital_id from demonstration_hospitals);

delete from public.hospital_admins
where hospital_id in (select hospital_id from demonstration_hospitals);

delete from public.broker_reports
where hospital_id in (select hospital_id from demonstration_hospitals);

delete from public.notices
where hospital_id in (select hospital_id from demonstration_hospitals);

delete from public.tests
where hospital_id in (select hospital_id from demonstration_hospitals);

delete from public.checklist_items
where hospital_id in (select hospital_id from demonstration_hospitals);

delete from public.rooms
where hospital_id in (select hospital_id from demonstration_hospitals);

delete from public.departments
where hospital_id in (select hospital_id from demonstration_hospitals);

delete from public.hospitals
where hospital_id in (select hospital_id from demonstration_hospitals);

commit;

select hospital_id, name_en, is_demo, is_active
from public.hospitals
order by name_en;
