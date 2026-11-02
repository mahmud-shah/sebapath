begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

alter table public.departments
  add column revision bigint not null default 0,
  add constraint departments_revision_valid
    check (revision >= 0);

create function sebapath_private.set_department_revision()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.revision := 0;
  else
    new.revision := old.revision + 1;
  end if;

  return new;
end;
$$;

revoke all on function sebapath_private.set_department_revision()
from public, anon, authenticated, service_role;

create trigger departments_set_revision
before insert or update on public.departments
for each row execute function sebapath_private.set_department_revision();

commit;