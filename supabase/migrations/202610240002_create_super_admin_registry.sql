begin;

-- Require the expected migration owner.
do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

create table sebapath_private.super_admins (
  user_id uuid primary key,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint super_admins_user_fk
    foreign key (user_id)
    references auth.users (id)
    on delete restrict
);

create trigger super_admins_set_updated_at
before update on sebapath_private.super_admins
for each row execute function public.set_updated_at();

alter table sebapath_private.super_admins
enable row level security;

-- Membership is private. No direct client or service-role access.
-- Controlled role-management functions will be added separately.
revoke all on table sebapath_private.super_admins
from public, anon, authenticated, service_role;

create function sebapath_private.is_super_admin()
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
      from sebapath_private.super_admins as membership
      where membership.user_id = (select auth.uid())
        and membership.is_active = true
    );
$$;

revoke all on function sebapath_private.is_super_admin()
from public, anon, authenticated, service_role;

grant execute on function sebapath_private.is_super_admin()
to authenticated;

commit;