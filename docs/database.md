# Sebapath database

## Purpose

Sebapath uses Supabase PostgreSQL for hospital-specific diagnostic test
information.

The first hospital dataset represents Dhaka Medical College Hospital.
All seeded information is demonstration data. It must not be used for real
hospital navigation, prices, preparation instructions, or service availability.

## Database files

Run migrations in this order:

1. `supabase/migrations/202610210001_create_locations.sql`
2. `supabase/migrations/202610210002_create_tests.sql`
3. `supabase/migrations/202610210003_create_checklists_and_notices.sql`
4. `supabase/migrations/202610210004_create_reports_and_admins.sql`
5. `supabase/migrations/202610210005_access_policies.sql`

After all migrations succeed, run:

- `supabase/seed.sql`

Database tests:

- `supabase/tests/phase-1-constraints.sql`
- `supabase/tests/phase-1-access.sql`
- `supabase/tests/phase-1-visibility.sql`

## Manual setup

Use a development Supabase project.

1. Open the Supabase SQL Editor.
2. Select the `postgres` execution role.
3. Run each complete migration separately, in the order above.
4. Confirm each migration succeeds before running the next.
5. Run the complete seed file once.
6. Run each complete database test separately.
7. Run the cleanup queries supplied with the tests.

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
- A broker report may reference a room.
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

Admin authorization comes from an active `hospital_admins` membership.

The authorization helper is:

`sebapath_private.is_hospital_admin(hospital_id)`

Keep `sebapath_private` outside the schemas exposed through the Data API.

Hospital admins can manage permitted directory records belonging to their
assigned hospital. They cannot grant themselves memberships or change
record hospital identifiers through the granted update permissions.

Hospital records and admin membership assignments require a trusted
administrative process. There is no patient account system.

## Anonymous reports

Reports store a hospital, optional room, category, status and timestamps.

The application does not request names, phone numbers, medical information,
attachments or free-text allegations for these reports.

Direct report insertion is denied to anonymous and authenticated database
roles. A validated server endpoint will be implemented in Phase 2.

Admins can read reports for their assigned hospital and update report status.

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
