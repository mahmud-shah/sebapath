begin isolation level read committed;

set local plpgsql.check_asserts = on;
set local statement_timeout = '60s';
set local application_name = 'sebapath-super-admin-race-a';

set local role authenticated;
set local request.jwt.claim.sub =
  '99000000-0000-4000-8000-000000000721';
set local request.jwt.claims =
  '{"sub":"99000000-0000-4000-8000-000000000721","role":"authenticated","aal":"aal2"}';

do $$
begin
  assert public.set_super_admin_status(
    '99000000-0000-4000-8000-000000000721',
    false,
    0
  ) = 1, 'Session A failed to deactivate its membership.';
end;
$$;

-- Hold the role-management lock while session B attempts its change.
select pg_sleep(30);

commit;

select 'PASS: session A committed its self-revocation' as result;