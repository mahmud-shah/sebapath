begin isolation level read committed;

set local plpgsql.check_asserts = on;
set local statement_timeout = '60s';

do $$
begin
  assert current_user = 'postgres',
    'Start this test as postgres.';

  assert exists (
    select 1
    from pg_stat_activity
    where datname = current_database()
      and application_name = 'sebapath-super-admin-race-a'
      and pid <> pg_backend_pid()
      and state = 'active'
      and wait_event = 'PgSleep'
  ), 'Session A is not holding its test window. The overlap test did not start.';
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000722';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000722","role":"authenticated","aal":"aal2"}';

do $$
declare
  timeout_count integer := 0;
  protected_last_admin boolean := false;
begin
  for attempt in 1..8 loop
    begin
      perform public.set_super_admin_status(
        '99000000-0000-4000-8000-000000000722',
        false,
        0
      );

      raise exception 'Session B unexpectedly deactivated the remaining administrator.';
    exception
      when lock_not_available then
        timeout_count := timeout_count + 1;

      when raise_exception then
        if sqlerrm <> 'LAST_SUPER_ADMIN' then
          raise;
        end if;

        protected_last_admin := true;
    end;

    exit when protected_last_admin;
  end loop;

  assert timeout_count > 0,
    'No lock timeout was observed. Concurrent contention was not verified.';

  assert protected_last_admin,
    'The remaining Super Admin was not protected after session A completed.';

  assert sebapath_private.is_super_admin() is true,
    'Session B should retain Super Admin authority.';
end;
$$;

rollback;

select 'PASS: concurrent contention observed; last Super Admin protected' as result;