begin isolation level read committed;

set local plpgsql.check_asserts = on;
set local statement_timeout = '60s';
set local application_name = 'sebapath-assignment-race-b';

do $$
begin
  assert current_user = 'postgres',
    'Start this test as postgres.';

  assert exists (
    select 1
    from pg_stat_activity
    where datname = current_database()
      and application_name = 'sebapath-assignment-race-a'
      and pid <> pg_backend_pid()
      and state = 'active'
      and xact_start is not null
  ), 'Session A is not running. Start A before B.';
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000782';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000782","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert sebapath_private.is_super_admin() is true,
    'B must still appear authorized before A commits.';
end;
$$;

do $$
begin
  begin
    perform public.set_hospital_admin_status(
      '91000000-0000-4000-8000-000000000781',
      '99000000-0000-4000-8000-000000000783',
      true,
      null
    );

    raise exception 'The revoked caller unexpectedly assigned hospital access.';
  exception
    when insufficient_privilege then
      assert sqlerrm = 'SUPER_ADMIN_REQUIRED',
        'The assignment failed for an unexpected authorization reason.';
  end;

  assert sebapath_private.is_super_admin() is false,
    'B retained authority after the committed revocation.';
end;
$$;

rollback;

select 'PASS: pending hospital assignment rejected its revoked caller'
  as result;