begin isolation level read committed;

set local plpgsql.check_asserts = on;
set local statement_timeout = '60s';
set local application_name = 'sebapath-assignment-race-a';

do $$
begin
  assert current_user = 'postgres',
    'Start this test as postgres.';
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000781';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000781","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert public.set_super_admin_status(
    '99000000-0000-4000-8000-000000000782',
    false,
    0
  ) = 1, 'Session A failed to revoke B.';
end;
$$;

reset role;

-- Commit only after B's assignment request is blocked by this transaction.
do $$
declare
  deadline timestamptz := clock_timestamp() + interval '30 seconds';
  observed_waiter boolean := false;
begin
  loop
    perform pg_stat_clear_snapshot();

    select exists (
      select 1
      from pg_stat_activity as activity
      where activity.datname = current_database()
        and activity.application_name = 'sebapath-assignment-race-b'
        and activity.pid <> pg_backend_pid()
        and activity.state = 'active'
        and activity.wait_event_type = 'Lock'
        and pg_backend_pid() = any(pg_blocking_pids(activity.pid))
    )
    into observed_waiter;

    exit when observed_waiter;

    if clock_timestamp() >= deadline then
      raise exception 'Session B did not block on session A within 30 seconds.';
    end if;

    perform pg_sleep(0.1);
  end loop;
end;
$$;

commit;

select 'PASS: session A observed the pending assignment and committed revocation'
  as result;