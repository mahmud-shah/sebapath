begin;

create schema sebapath_private;

revoke all on schema sebapath_private
from public, anon, authenticated;

grant usage on schema sebapath_private
to authenticated;

create function sebapath_private.is_hospital_admin(
  p_hospital_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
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

revoke all on table
  public.hospitals,
  public.departments,
  public.rooms,
  public.tests,
  public.test_aliases,
  public.test_preparations,
  public.checklist_items,
  public.test_checklist_items,
  public.notices,
  public.broker_reports,
  public.hospital_admins
from public, anon, authenticated;

grant usage on schema public
to anon, authenticated, service_role;

grant select on table
  public.hospitals,
  public.departments,
  public.rooms,
  public.tests,
  public.test_aliases,
  public.test_preparations,
  public.checklist_items,
  public.test_checklist_items,
  public.notices
to anon, authenticated;

grant insert, delete on table
  public.departments,
  public.rooms,
  public.tests,
  public.test_aliases,
  public.test_preparations,
  public.checklist_items,
  public.test_checklist_items,
  public.notices
to authenticated;

grant update (
  slug,
  name_bn,
  name_en,
  is_active
)
on public.departments
to authenticated;

grant update (
  department_id,
  slug,
  name_bn,
  name_en,
  building_name_bn,
  building_name_en,
  floor_number,
  floor_label_bn,
  floor_label_en,
  room_number,
  landmark_bn,
  landmark_en,
  directions_bn,
  directions_en,
  is_active
)
on public.rooms
to authenticated;

grant update (
  department_id,
  room_id,
  payment_room_id,
  slug,
  name_bn,
  name_en,
  explanation_bn,
  explanation_en,
  operating_hours_bn,
  operating_hours_en,
  sample_collection_hours_bn,
  sample_collection_hours_en,
  report_delivery_bn,
  report_delivery_en,
  fasting_required,
  token_required,
  appointment_required,
  cost_type,
  cost_amount,
  price_source,
  price_verified_at,
  is_active
)
on public.tests
to authenticated;

grant update (
  alias,
  language
)
on public.test_aliases
to authenticated;

grant update (
  instruction_bn,
  instruction_en,
  display_order
)
on public.test_preparations
to authenticated;

grant update (
  slug,
  name_bn,
  name_en,
  description_bn,
  description_en,
  is_active
)
on public.checklist_items
to authenticated;

grant update (
  test_id,
  room_id,
  title_bn,
  title_en,
  message_bn,
  message_en,
  notice_type,
  starts_at,
  ends_at,
  is_active
)
on public.notices
to authenticated;

grant select on public.hospital_admins
to authenticated;

grant select on public.broker_reports
to authenticated;

grant update (status) on public.broker_reports
to authenticated;

grant select, insert, update, delete on table
  public.hospitals,
  public.departments,
  public.rooms,
  public.tests,
  public.test_aliases,
  public.test_preparations,
  public.checklist_items,
  public.test_checklist_items,
  public.notices,
  public.broker_reports,
  public.hospital_admins
to service_role;

create policy hospitals_public_read
on public.hospitals
for select
to anon, authenticated
using (is_active = true);

create policy hospitals_admin_read
on public.hospitals
for select
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy departments_public_read
on public.departments
for select
to anon, authenticated
using (
  is_active = true
  and exists (
    select 1
    from public.hospitals as hospital
    where hospital.hospital_id = departments.hospital_id
      and hospital.is_active = true
  )
);

create policy departments_admin_manage
on public.departments
for all
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy rooms_public_read
on public.rooms
for select
to anon, authenticated
using (
  is_active = true
  and exists (
    select 1
    from public.hospitals as hospital
    where hospital.hospital_id = rooms.hospital_id
      and hospital.is_active = true
  )
);

create policy rooms_admin_manage
on public.rooms
for all
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy tests_public_read
on public.tests
for select
to anon, authenticated
using (
  is_active = true
  and exists (
    select 1
    from public.hospitals as hospital
    where hospital.hospital_id = tests.hospital_id
      and hospital.is_active = true
  )
  and exists (
    select 1
    from public.departments as department
    where department.hospital_id = tests.hospital_id
      and department.department_id = tests.department_id
      and department.is_active = true
  )
);

create policy tests_admin_manage
on public.tests
for all
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy test_aliases_public_read
on public.test_aliases
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.tests as test
    where test.hospital_id = test_aliases.hospital_id
      and test.test_id = test_aliases.test_id
      and test.is_active = true
  )
);

create policy test_aliases_admin_manage
on public.test_aliases
for all
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy test_preparations_public_read
on public.test_preparations
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.tests as test
    where test.hospital_id = test_preparations.hospital_id
      and test.test_id = test_preparations.test_id
      and test.is_active = true
  )
);

create policy test_preparations_admin_manage
on public.test_preparations
for all
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy checklist_items_public_read
on public.checklist_items
for select
to anon, authenticated
using (
  is_active = true
  and exists (
    select 1
    from public.hospitals as hospital
    where hospital.hospital_id = checklist_items.hospital_id
      and hospital.is_active = true
  )
);

create policy checklist_items_admin_manage
on public.checklist_items
for all
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy test_checklist_items_public_read
on public.test_checklist_items
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.tests as test
    where test.hospital_id = test_checklist_items.hospital_id
      and test.test_id = test_checklist_items.test_id
      and test.is_active = true
  )
  and exists (
    select 1
    from public.checklist_items as item
    where item.hospital_id = test_checklist_items.hospital_id
      and item.item_id = test_checklist_items.item_id
      and item.is_active = true
  )
);

create policy test_checklist_items_admin_manage
on public.test_checklist_items
for all
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy notices_public_read
on public.notices
for select
to anon, authenticated
using (
  is_active = true
  and starts_at <= now()
  and (ends_at is null or ends_at > now())
  and exists (
    select 1
    from public.hospitals as hospital
    where hospital.hospital_id = notices.hospital_id
      and hospital.is_active = true
  )
);

create policy notices_admin_manage
on public.notices
for all
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy hospital_admins_read_own
on public.hospital_admins
for select
to authenticated
using (
  user_id = (select auth.uid())
);

create policy broker_reports_admin_read
on public.broker_reports
for select
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
);

create policy broker_reports_admin_update
on public.broker_reports
for update
to authenticated
using (
  sebapath_private.is_hospital_admin(hospital_id)
)
with check (
  sebapath_private.is_hospital_admin(hospital_id)
);

commit;