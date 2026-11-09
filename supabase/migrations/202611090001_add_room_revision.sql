begin;

do $$
begin
  if current_user <> 'postgres' then
    raise exception 'Run this migration as postgres.';
  end if;
end;
$$;

alter table public.rooms
  add column revision bigint not null default 0,
  add constraint rooms_revision_valid
    check (revision >= 0);

create function sebapath_private.set_room_revision()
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

revoke all on function sebapath_private.set_room_revision()
from public, anon, authenticated, service_role;

create trigger rooms_set_revision
before insert or update on public.rooms
for each row execute function sebapath_private.set_room_revision();

commit;