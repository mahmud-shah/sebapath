# Sebapath database

## Purpose

Sebapath uses Supabase PostgreSQL for hospital-specific diagnostic test
information.

`supabase/seed.sql` adds a demonstration hospital for development projects.
Its information must not be used for real hospital navigation, prices,
preparation instructions, or service availability. The live project contains
no seeded data: real hospitals are added from the staff area.

## Database files

Run migrations in filename order.

Phase 1 schema:

1. `202610210001_create_locations.sql`: hospitals, departments, rooms
2. `202610210002_create_tests.sql`: tests, aliases, preparation steps
3. `202610210003_create_checklists_and_notices.sql`: checklist items, notices
4. `202610210004_create_reports_and_admins.sql`: broker reports, hospital admins
5. `202610210005_access_policies.sql`: grants and row-level security

Phase 2 and Phase 5:

6. `202610210006_submit_broker_reports.sql`: report submission function
7. `202610220001_add_verified_map_destinations.sql`: verified map locations

Phase 7 staff access:

8. `202610240001_require_admin_mfa.sql`: MFA for hospital admins
9. `202610240002_create_super_admin_registry.sql`: super admin registry
10. `202610240003_manage_super_admin_roles.sql`: audited super admin changes
11. `202610240004_bootstrap_super_admin.sql`: one-time first super admin
12. `202610240005_super_admin_hospital_access.sql`: super admin access to every hospital
13. `202610240006_manage_hospital_admin_roles.sql`: audited hospital admin assignment
14. `202610260001_get_staff_access.sql`: caller's role and hospitals
15. `202610290001_get_hospital_admin_membership.sql`: membership lookup
16. `202610310001_get_staff_hospitals.sql`: hospitals the caller manages

Phase 7 hospital content:

17. `202611020001_add_department_revision.sql`
18. `202611020002_save_staff_department.sql`
19. `202611060001_get_staff_departments.sql`
20. `202611090001_add_room_revision.sql`
21. `202611090002_save_staff_room.sql`
22. `202611090003_get_staff_rooms.sql`
23. `202611180001_add_test_revision.sql`
24. `202611180002_save_staff_test.sql`
25. `202611180003_get_staff_tests.sql`
26. `202611190001_save_staff_test_aliases.sql`
27. `202611190002_get_staff_test_aliases.sql`
28. `202611190003_save_staff_test_preparations.sql`
29. `202611190004_get_staff_test_preparations.sql`
30. `202611190005_add_checklist_item_revision.sql`
31. `202611190006_save_staff_checklist_item.sql`
32. `202611190007_get_staff_checklist_items.sql`
33. `202611200001_save_staff_test_checklist_items.sql`
34. `202611200002_get_staff_test_checklist_items.sql`
35. `202611210001_add_notice_revision.sql`
36. `202611210002_save_staff_notice.sql`
37. `202611210003_get_staff_notices.sql`
38. `202611220001_get_super_admin_membership.sql`: super admin membership lookup
39. `202611220002_add_hospital_revision.sql`
40. `202611220003_save_staff_hospital.sql`
41. `202611220004_get_staff_hospital.sql`
42. `202611270001_get_hospital_admins.sql`: a hospital's admins with their emails
43. `202611270002_find_staff_user_by_email.sql`: staff account lookup by email
44. `202611270003_add_broker_report_revision.sql`
45. `202611270004_set_staff_broker_report_status.sql`
46. `202611270005_get_staff_broker_reports.sql`

Phase 8:

47. `202612030001_add_broker_report_place.sql`: optional report place

Phase 9:

48. `202612050001_create_staff_invites.sql`: staff invite links

Phase 10:

49. `202612080001_delete_staff_records.sql`: audited deletes for super admins

All files are in `supabase/migrations/`. After all migrations succeed, run
`supabase/seed.sql` once.

Database tests are in `supabase/tests/`. Run each file separately, after the
migrations its phase depends on.

Two-session concurrency tests are in `supabase/tests/manual/`. Each set has a
setup file, two session files that run at the same time in separate SQL
Editor tabs, and a file that verifies the result and cleans up. Read the
setup file before starting a set.

## Manual setup

Use a development Supabase project.

1. Open the Supabase SQL Editor.
2. Select the `postgres` execution role.
3. Run each complete migration separately, in the order above.
4. Confirm each migration succeeds before running the next.
5. Run the complete seed file once.
6. Run each complete database test separately.
7. Run the cleanup queries supplied with the tests.

Phase 7 to Phase 10 tests require `plpgsql.check_asserts` to be on, which is the
PostgreSQL default. Each Phase 7 test is a single `do` block that removes its
own fixtures and ends with a `PASS` notice.

The migrations and seed are intended for initial setup. Do not rerun them
blindly against an existing database.

The seed refuses to run when hospital records already exist.

## Migration tracking

These migrations are currently executed manually in the SQL Editor.

Manual execution does not register their filenames in the Supabase CLI
migration history. Do not later run `supabase db push` against this project
without first reconciling the existing schema and migration history.

After a migration has been applied, preserve that file. Future schema
changes should use a new migration.

## Tables

| Table                  | Purpose                                                             |
| ---------------------- | ------------------------------------------------------------------- |
| `hospitals`            | Hospital identity, demonstration status, helpline and availability  |
| `departments`          | Departments belonging to a hospital                                 |
| `rooms`                | Buildings, floors, rooms, landmarks and directions                  |
| `tests`                | Test descriptions, locations, timings, preparation flags and prices |
| `test_aliases`         | Bangla, English and Banglish search aliases                         |
| `test_preparations`    | Ordered preparation instructions for a test                         |
| `checklist_items`      | Reusable items patients may need to bring                           |
| `test_checklist_items` | Links tests to checklist items                                      |
| `notices`              | Hospital, room or test notices with publication windows             |
| `broker_reports`       | Structured anonymous reports                                        |
| `hospital_admins`      | Hospital-specific staff memberships                                 |

Private tables in `sebapath_private`:

| Table                           | Purpose                                     |
| ------------------------------- | ------------------------------------------- |
| `super_admins`                  | Super admin memberships                     |
| `super_admin_bootstrap`         | Record of the one-time first super admin    |
| `admin_role_lock`               | Serializes role changes against staff saves |
| `super_admin_audit_log`         | Super admin changes                         |
| `hospital_admin_audit_log`      | Hospital admin assignments and revocations  |
| `department_audit_log`          | Department saves                            |
| `room_audit_log`                | Room saves                                  |
| `test_audit_log`                | Test saves                                  |
| `test_alias_audit_log`          | Test alias saves                            |
| `test_preparation_audit_log`    | Test preparation step saves                 |
| `checklist_item_audit_log`      | Checklist item saves                        |
| `test_checklist_item_audit_log` | Test checklist link saves                   |
| `notice_audit_log`              | Notice saves                                |
| `hospital_audit_log`            | Hospital saves                              |
| `broker_report_audit_log`       | Report status changes                       |

## Hospital isolation

The root hospital identifier is `hospitals.hospital_id`.

Every application table contains `hospital_id`. Child relationships use
composite foreign keys where required to prevent references across hospitals.

Examples:

- A test cannot reference another hospital's department.
- A test cannot reference another hospital's room or payment room.
- A checklist link cannot connect records from different hospitals.
- A report cannot reference another hospital's room.

Adding another hospital requires records and authorized staff memberships,
without introducing hospital-specific application code.

Supabase manages `auth.users` separately. Hospital admin memberships reference
its user identifier.

## Main relationships

- A hospital has departments, rooms, tests, checklist items, notices,
  reports and admin memberships.
- A room may belong to a department.
- A test belongs to a department.
- A test may reference a service room and a payment room.
- A test has aliases and preparation instructions.
- Tests and checklist items have a many-to-many relationship.
- A notice may reference a test or room.
- A broker report may reference a room or name a common place, not both.
- An admin membership links an Auth user to a hospital.

## Public access

Anonymous visitors and signed-in users can read published directory data.

Public visibility requires the relevant active hospital and record.
Tests also require an active department.

Aliases and preparation instructions follow the visibility of their parent
test. Checklist links require a visible test and active checklist item.

Public notices must be active, have started, and not have reached their
end time.

An inactive room is hidden independently. Its test may remain visible.
Consumers must handle an unavailable room without inventing directions.

## Staff access

There are two staff roles:

- A super admin manages every hospital and assigns hospital admins.
- A hospital admin manages the hospitals they are assigned to.

Both roles require multi-factor authentication. A role counts only when the
session has reached `aal2`, meaning the staff member has entered an
authenticator code.

The authorization helpers are:

- `sebapath_private.is_super_admin()`
- `sebapath_private.is_hospital_admin(hospital_id)`
- `sebapath_private.can_manage_hospital(hospital_id)`, true for either role

Keep `sebapath_private` outside the schemas exposed through the Data API.

### First super admin

1. Create the first staff account in Supabase Authentication. Later staff are
   invited from the staff page instead (see Staff invites below).
2. Run as `postgres` in the SQL Editor:

   ```sql
   select sebapath_private.bootstrap_super_admin('<auth user id>');
   ```

3. Sign in at `/staff` and set up the authenticator app.

The bootstrap runs once. It refuses to run again, or when a super admin
already exists or has ever existed.

### Role changes

`set_super_admin_status` grants or revokes super admin access and refuses to
deactivate the last active super admin. Only a super admin can call it,
through the super admin form on the staff page.

`set_hospital_admin_status` assigns or revokes a hospital admin. Only a super
admin can call it, through the Admins tab of each hospital on the staff page.

Two lookups support that tab, and only a super admin can call them.
`get_hospital_admins` lists a hospital's admins with their emails, active or
not. `find_staff_user_by_email` finds a staff account by email, ignoring case
and surrounding spaces. It skips anonymous and deleted accounts, returns a null
user when nothing matches, and refuses an email that matches more than one
account. The super admin form uses the same email lookup.

### Staff invites

A super admin invites a new staff member to one hospital with a single-use
link instead of creating the account in Supabase Authentication.

- `create_staff_invite` stores the invite for an email and hospital. The
  server makes a random token and sends only its SHA-256 hash; the token
  itself is never stored. The invite expires after 48 hours. An email that
  already has an account is refused, so existing accounts are assigned through
  the Admins tab instead. A new invite for the same email revokes the earlier
  one.
- `get_staff_invites` lists a hospital's pending invites, marking expired ones,
  and `revoke_staff_invite` cancels one. Only a super admin can call these.
- `get_staff_invite_by_token` and `complete_staff_invite` are granted to the
  service role only and are called by the server when the invite link is
  opened. Completing checks that the invite is pending and unexpired, that its
  creator is still an active super admin, and that the new account's email
  matches. It then makes the account an admin of the invited hospital, audits
  the assignment as the inviting super admin, and marks the invite accepted,
  all in one transaction.

Invites live in `sebapath_private.staff_invites`, which no client role can
read or write.

Both changes are audited and use revisions to reject stale requests.

### Hospitals

`save_staff_hospital` creates a hospital or edits its names, web address
name, helpline, map destination, demonstration status and visibility. Only a
super admin can call it, through the hospital form on the staff page.
Hospital admins can read their own hospitals through `get_staff_hospital`, but
cannot change them. Direct writes to `hospitals`
are revoked.

Patients see a hospital only while it is active. A helpline cannot be stored
without a verification date: a new or changed helpline must be confirmed,
which sets `helpline_verified_at` to the time of saving, and an unchanged
helpline keeps its date. Removing the helpline clears the date.

Like the content saves below, a hospital save requires the loaded revision,
writes an audit record and takes the role lock.

### Editing hospital content

Departments, rooms, tests, checklist items and notices are changed only
through `save_staff_department`, `save_staff_room`, `save_staff_test`,
`save_staff_checklist_item` and `save_staff_notice`. Direct inserts, updates
and deletes on those tables are revoked.

Each save function:

- requires MFA and `can_manage_hospital` for the hospital;
- checks that referenced departments, rooms and tests belong to the same
  hospital;
- requires the revision the editor loaded, so a stale edit is rejected;
- writes an audit record;
- takes the role lock, so a save cannot complete after its author's access
  was revoked.

A database trigger increments `revision` on every change. Staff cannot set
it directly.

Test prices are verified by the server clock. When staff confirm a price,
`price_verified_at` is set to the time of saving. An unconfirmed price keeps
its earlier verification only if the price type, amount and source are all
unchanged; otherwise the verification is cleared.

Test aliases are changed only through `save_staff_test_aliases`, which
replaces a test's whole alias list in one save. Instead of a revision, the
editor sends back the list it loaded; if the current list differs, the save
is rejected as a conflict. A test can have at most 20 aliases.

Preparation steps are saved the same way through
`save_staff_test_preparations`. The list's order is part of the comparison,
so reordering counts as a change, and saved steps are numbered from one.
A test can have at most 20 steps.

Links between a test and checklist items are saved through
`save_staff_test_checklist_items`, which replaces the test's whole set of
item IDs. The editor sends back the set it loaded, and a different current
set is rejected as a conflict. Every item must belong to the test's
hospital. A test can link at most 50 items. Inactive items may stay linked,
but patients do not see them.

A notice without a start time starts at the time of the save request by the
database clock, the same clock that decides when patients can see it, so a
wrong device clock cannot hide or reveal a notice early. An end time must be
after the start. Staff see every notice, including scheduled, expired and
inactive ones.

Report status is changed only through `set_staff_broker_report_status`,
which works like the content saves: it requires MFA, `can_manage_hospital`
and the loaded revision, takes the role lock and audits every real change. A
report can move between new, reviewed and closed in any direction, so a
closed report can be reopened. `get_staff_broker_reports` lists a hospital's
reports newest first, up to 100 at a time, with an optional status filter and
the number of reports in each status. The next page continues after the last
report's time and ID.

Only a super admin can delete, through `delete_staff_hospital`,
`delete_staff_department`, `delete_staff_room`, `delete_staff_test`,
`delete_staff_checklist_item` and `delete_staff_notice`. Each takes the
loaded revision and the role lock, like a save. A record that something still
uses is not deleted; the function returns `in-use` with the number of each
kind of record that uses it:

| Deleting       | Blocked by                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| Hospital       | departments, rooms, tests, checklist items, notices, broker reports, active admins, unexpired pending invites |
| Department     | rooms and tests in the department                                                                             |
| Room           | tests using it as their room or payment room, notices and broker reports naming it                            |
| Test           | notices about the test                                                                                        |
| Checklist item | tests that list the item                                                                                      |
| Notice         | nothing                                                                                                       |

Deleting a test also deletes its search names, preparation steps and
checklist links. Deleting a hospital also deletes its removed admins and its
accepted, revoked and expired invites. Broker reports are never deleted. The
audit log keeps the deleted record, including those removed with it, as
`previous_value` with no `next_value`; invite token hashes are not kept.

## Anonymous reports

Reports store a hospital, an optional room or common place, category, status
and timestamps. The common places are the main gate, ticket counter, payment
counter, pharmacy, corridor and outside the hospital.

The application does not request names, phone numbers, medical information,
attachments or free-text allegations for these reports.

Direct report insertion is denied to anonymous and authenticated database
roles. Reports are submitted through the server endpoint, which calls
`submit_broker_report` with the service role.

Staff can read reports for hospitals they manage and change their status
through `set_staff_broker_report_status`. Direct updates are revoked.

Do not interpret an empty report table as evidence that no incidents occurred.

## Privileged credentials

The Supabase service role has privileged database access.

Never place secret or service-role keys in:

- Browser code
- Variables beginning with `NEXT_PUBLIC_`
- Git commits
- Screenshots or shared logs

API validation and authorization remain necessary when privileged server
credentials are used.

## Unknown values

Unknown values must remain distinguishable from confirmed values.

- `cost_amount = NULL` means the amount is unknown.
- `cost_type = NULL` means the pricing category is unknown.
- A free test has a confirmed cost amount of zero.
- Nullable preparation, token and appointment flags mean unknown.
- Missing opening hours do not mean the service is always open.
- Missing report delivery information does not mean same-day delivery.
- Missing helpline information must not produce a fabricated number.

A verified price requires an amount, source and verification timestamp.
A recorded timestamp alone does not independently prove that the source is
correct.

Application totals must disclose unknown prices rather than treating them
as zero.

## Timestamps

Records have creation and update timestamps.

Update triggers maintain `updated_at`. This records a database change,
not independent hospital verification.

Price and helpline verification timestamps are separate from general
record update timestamps.

## Demonstration seed

Expected initial counts:

| Table                  | Count |
| ---------------------- | ----: |
| `hospitals`            |     1 |
| `departments`          |     3 |
| `rooms`                |     4 |
| `tests`                |     6 |
| `test_aliases`         |    18 |
| `test_preparations`    |     6 |
| `checklist_items`      |     2 |
| `test_checklist_items` |    10 |
| `notices`              |     1 |
| `broker_reports`       |     0 |
| `hospital_admins`      |     0 |

The hospital is marked as demonstration data.

Rooms, directions and checklist examples are fictional. Prices, hospital
helpline, actual service hours and clinical preparation requirements remain
unverified.

The seed creates no staff accounts or admin memberships.

The Phase 1, Phase 5 and Phase 7 administrator MFA tests use the seeded
hospital, so they run only on a project that has the seed.

## Removing demonstration data

Before the live site opens, run
`supabase/scripts/remove-demonstration-hospitals.sql` once as `postgres`. It
deletes every hospital marked as demonstration data, with its departments,
rooms, tests, checklist items, notices, broker reports, admin assignments and
staff invites. Staff accounts and audit logs are kept. It stops without
changes when no hospital is marked as demonstration data, and ends by listing
the hospitals that remain.

Never run `supabase/seed.sql` on the live project.

## Testing

Run database tests as `postgres` in the Supabase SQL Editor.

Each test uses a transaction ending in `ROLLBACK`. Execute the complete
file, including the rollback.

The access test temporarily creates an Auth user record and admin
membership. A successful rollback removes both.

Tests cover:

- Required fields and constraints
- Cross-hospital relationship rejection
- Price consistency
- Duplicate prevention
- Timestamp updates
- Anonymous permissions
- Signed-in users without admin memberships
- Hospital admin isolation
- Membership revocation
- Inactive records and dependent visibility
- Notice publication windows

Phase 7 tests also cover:

- MFA requirements for every staff function
- Super admin bootstrap, role changes, membership lookup and last super admin protection
- Hospital admin assignment, revocation, isolation, listing and email lookup
- Hospital, department, room, test, alias, preparation, checklist item, test checklist link, notice and report status saves, revisions and audit records
- Server-side price verification
- Rejected direct writes to hospitals, departments, rooms, tests, aliases, preparation steps, checklist items, test checklist links, notices and reports

The Phase 8 report place test, `phase-8-report-places.sql`, is a single `do`
block like the Phase 7 tests. It covers report places, a room and a place
together, and another hospital's room.

The Phase 9 staff invite test, `phase-9-staff-invites.sql`, covers invite
privileges, MFA and super admin requirements, input validation, replaced,
expired, revoked and single-use invites, account matching, the audited
assignment, and invites that lapse with their super admin.

The Phase 10 deletion test, `phase-10-staff-deletes.sql`, covers privileges,
MFA and super admin requirements, input validation, records in another
hospital, stale revisions, the usage that blocks each kind of deletion,
deletions with their audit records, and records removed with a test or a
hospital.

The manual two-session tests cover role changes, revocation during a save,
and conflicting hospital, department, room, test and report status saves.

These tests do not perform real login, exercise HTTP endpoints or verify
hospital information.

`npm.cmd test` runs application tests, not these SQL scripts.

## Handling failures

Stop when a migration or test fails. Preserve the exact error message.

Do not remove constraints or disable row-level security to make a test pass.

If the SQL session reports an aborted transaction, execute:

```sql
ROLLBACK;
```

Inspect the database state before attempting another migration.

No production reset or destructive recovery procedure is included in this
development setup.
