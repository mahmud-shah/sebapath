# Sebapath API

## Scope

Phase 2 provides hospital directory data, test search, test details,
notices, and anonymous broker reporting. Phase 7 adds staff endpoints for
managing hospital information.

Patient-facing endpoints require no login. Staff endpoints require a signed-in
staff session with multi-factor authentication.

The seeded Dhaka Medical College Hospital dataset is demonstration data.
Its locations and instructions must not be presented as verified hospital
information. Unknown prices, hours, and preparation requirements remain
unknown.

## Local server

Run these commands from the project root:

    npm.cmd run build
    npm.cmd run start -- --port 3001

Local base URL:

    http://localhost:3001

Restart the production server after rebuilding changed application code.

## Endpoints

| Method | Path                                       | Purpose                                        |
| ------ | ------------------------------------------ | ---------------------------------------------- |
| GET    | /api/hospitals                             | List publicly available hospitals              |
| GET    | /api/hospitals/{hospitalId}/departments    | List hospital departments                      |
| GET    | /api/hospitals/{hospitalId}/tests          | List hospital tests with pagination            |
| GET    | /api/hospitals/{hospitalId}/tests/{testId} | Retrieve a test and its related instructions   |
| GET    | /api/hospitals/{hospitalId}/notices        | List currently visible notices with pagination |
| GET    | /api/hospitals/{hospitalId}/search?q=xray  | Search within one hospital                     |
| POST   | /api/hospitals/{hospitalId}/reports        | Submit an anonymous broker report              |

Replace path parameters with actual UUIDs. Do not include braces in URLs.

In a development project with the seed, the demonstration hospital UUID is:

    10000000-0000-4000-8000-000000000001

## Public data

Public reads use a Supabase publishable key and database row-level
security policies.

Hospital-specific queries include the hospital identifier. Related
database records use constraints that prevent references across hospitals.

Public responses select the fields required by the application rather
than exposing every database column.

Successful directory responses contain a `data` property. Paginated
directory responses also contain pagination information.

Test details include available hospital, department, room, payment
location, alias, preparation, and checklist information.

A missing value is not a negative answer:

- A null price is unknown, not free.
- A null fasting requirement is unknown, not permission to eat.
- A null token or appointment requirement is unknown, not confirmation
  that neither is needed.
- A null room or helpline must not be replaced with invented information.

## Validation and errors

Identifiers must be valid UUIDs.

Query schemas reject unsupported parameters and invalid values.
Routes also reject repeated query parameters where a single value
is expected.

The test and notice directories default to 20 results per page and allow
at most 50 results per page. Page numbers are limited to 1000.

HTTP status meanings:

| Status | Meaning                                                      |
| ------ | ------------------------------------------------------------ |
| 200    | Successful read                                              |
| 201    | Report created                                               |
| 400    | Invalid identifier, query, JSON, or report input             |
| 404    | Requested public resource was not found                      |
| 405    | HTTP method is unsupported                                   |
| 413    | Report body exceeds the permitted size                       |
| 415    | Report request is not application/json                       |
| 429    | Hospital report submission limit was reached                 |
| 503    | Required configuration or a backend operation is unavailable |

Errors use machine-readable codes. The web interface will translate
these codes into patient-facing messages.

Database errors and credentials must not be returned to patients.

Application JSON responses use no-store caching and the nosniff header.
Next.js may generate its own responses for unsupported methods.

Every response also carries the security headers listed in
[deployment.md](deployment.md#security-headers).

## Search

Search accepts Bangla, English, and explicitly stored Banglish aliases.

Normalization handles case, punctuation, spacing, Bangla digits, and
selected invisible characters. Matching considers test names and aliases,
departments, and room-related text.

Exact matches receive higher scores than prefix and fuzzy matches.
Numeric room tokens require exact matching to avoid confusing locations
such as room 101 and room 201.

Banglish support depends on maintained aliases. It is not automatic
translation or unrestricted transliteration.

Search input is limited to 80 characters. A response returns at most
20 matches and indicates whether additional matches exist.

The current implementation reads and ranks a hospital's search records
in batches. It supports at most 2000 indexed tests per hospital and
fails rather than silently searching an incomplete index.

## Anonymous reports

Request header:

    Content-Type: application/json

Example body:

    {"category":"overcharging","room_id":"30000000-0000-4000-8000-000000000001"}

Supported categories:

- broker_solicitation
- overcharging
- unofficial_payment

A report may name where it happened: either a room identifier or one of
these places, not both.

- main_gate
- ticket_counter
- payment_counter
- pharmacy
- corridor
- outside_hospital

Example body with a place:

    {"category":"broker_solicitation","place":"main_gate"}

Both fields are optional and may be null. A supplied room must belong to the
selected hospital and be active.

Only the category, an optional room identifier and an optional place are
accepted. The endpoint does not accept names, phone numbers, medical details,
free text, status, or a client-selected hospital identifier in the request
body.

The maximum request body size is 1024 bytes. The reader counts actual
streamed bytes and validates UTF-8 and JSON.

Successful response:

    {"data":{"report_id":"764b5ac7-4a3c-479d-8ef2-89f1f0ab3419"}}

The identifier above is an example from a deleted synthetic test report.

There is no public report listing endpoint. GET requests to the reports
route return HTTP 405.

## Report database function

Migration `202610210006_submit_broker_reports.sql` adds the
`submit_broker_report` database function and its supporting index.
Migration `202612030001_add_broker_report_place.sql` adds the optional place.

The function:

- Validates the category, active hospital, and optional active room or
  place, and rejects a room and a place together.
- Serializes submissions using a lock on the selected hospital.
- Allows at most 60 reports per hospital during a rolling one-minute
  window.
- Creates reports with status new.
- Allows execution by service_role, with execution denied to anon and
  authenticated roles.

A rate-limited API response includes Retry-After: 60.

This is a shared hospital limit, not a per-person allowance or a complete
abuse prevention system.

The application calls the function from a server-only service module.

A report submission is not idempotent. Repeating a successful request can
create another report. Clients must not automatically retry report
submissions after an uncertain network outcome.

## Staff endpoints

| Method | Path                                                | Purpose                                        |
| ------ | --------------------------------------------------- | ---------------------------------------------- |
| GET    | /api/staff/access                                   | The caller's staff role and hospitals          |
| GET    | /api/staff/hospitals                                | Hospitals the caller manages                   |
| POST   | /api/staff/hospitals                                | Add or edit a hospital                         |
| GET    | /api/staff/hospitals/details?hospitalId=            | One hospital's details for editing             |
| POST   | /api/staff/hospital-admins                          | Assign or revoke a hospital admin              |
| GET    | /api/staff/hospital-admins/list?hospitalId=         | A hospital's admins with their emails          |
| POST   | /api/staff/staff-users/lookup                       | Find a staff account by email                  |
| GET    | /api/staff/staff-invites?hospitalId=                | A hospital's pending staff invites             |
| POST   | /api/staff/staff-invites                            | Invite a new staff member to a hospital        |
| POST   | /api/staff/staff-invites/revoke                     | Cancel a pending invite                        |
| POST   | /api/staff/staff-invites/open                       | Read an invite from its link                   |
| POST   | /api/staff/staff-invites/accept                     | Set a password and accept an invite            |
| GET    | /api/staff/super-admins?userId=                     | Look up a super admin membership               |
| POST   | /api/staff/super-admins                             | Grant or revoke super admin access             |
| GET    | /api/staff/departments?hospitalId=                  | List a hospital's departments for editing      |
| POST   | /api/staff/departments                              | Create or update a department                  |
| GET    | /api/staff/rooms?hospitalId=                        | List a hospital's rooms for editing            |
| POST   | /api/staff/rooms                                    | Create or update a room                        |
| GET    | /api/staff/tests?hospitalId=                        | List a hospital's tests for editing            |
| POST   | /api/staff/tests                                    | Create or update a test                        |
| GET    | /api/staff/test-aliases?hospitalId=&testId=         | A test's search names                          |
| POST   | /api/staff/test-aliases                             | Replace a test's search names                  |
| GET    | /api/staff/test-preparations?hospitalId=&testId=    | A test's preparation steps                     |
| POST   | /api/staff/test-preparations                        | Replace a test's preparation steps             |
| GET    | /api/staff/checklist-items?hospitalId=              | List a hospital's items to bring               |
| POST   | /api/staff/checklist-items                          | Create or update an item to bring              |
| GET    | /api/staff/test-checklist-items?hospitalId=&testId= | A hospital's items and which ones a test links |
| POST   | /api/staff/test-checklist-items                     | Replace the items a test links                 |
| GET    | /api/staff/notices?hospitalId=                      | List a hospital's notices for editing          |
| POST   | /api/staff/notices                                  | Create or update a notice                      |
| GET    | /api/staff/broker-reports?hospitalId=&status=       | One page of a hospital's patient reports       |
| POST   | /api/staff/broker-reports                           | Change a patient report's status               |
| POST   | /api/staff/hospitals/delete                         | Delete a hospital                              |
| POST   | /api/staff/departments/delete                       | Delete a department                            |
| POST   | /api/staff/rooms/delete                             | Delete a room                                  |
| POST   | /api/staff/tests/delete                             | Delete a test                                  |
| POST   | /api/staff/checklist-items/delete                   | Delete an item to bring                        |
| POST   | /api/staff/notices/delete                           | Delete a notice                                |

Adding or editing a hospital, managing hospital admins and super admins,
looking up staff accounts, managing invites and deleting require a super admin. Hospital details and content
endpoints require a super admin or an admin of the requested hospital.

All staff endpoints:

- read the session from cookies and forward refreshed session cookies;
- return private, no-store responses with the nosniff header;
- verify that the response belongs to the caller and the requested hospital;
- return generic error codes only.

POST requests must come from the same origin and use `application/json`.
The staff account lookup is a POST so that the email stays out of addresses
and server logs.
The report list returns 20 reports per page, newest first, with the number
of reports in each status. To load the next page, send the time and ID of the
last report shown as `beforeCreatedAt` and `beforeReportId`. A report can move
between `new`, `reviewed` and `closed` in any direction.
Body limits are 2,048 bytes for department, admin and report status changes, 8 KiB for
hospitals and test checklist links, 32 KiB for items to bring, 96 KiB for rooms and
notices, 128 KiB for search names, 160 KiB for tests and 1.5 MiB for
preparation steps.

Saves of single records require the revision the editor loaded. Saves that
replace a test's list of search names, preparation steps or linked items
send the list the editor loaded instead. Either way, a stale save returns a
`*_CHANGE_CONFLICT` code with HTTP 409. An uncertain result returns a
`*_OUTCOME_UNKNOWN` code with HTTP 503, and clients do not retry it
automatically, because the change may already have been made.

Common staff error codes:

| Status | Code                        | Meaning                                  |
| ------ | --------------------------- | ---------------------------------------- |
| 400    | `INVALID_*`                 | Invalid query or change                  |
| 401    | `AUTHENTICATION_REQUIRED`   | No signed-in session                     |
| 403    | `MFA_REQUIRED`              | Authenticator code not yet entered       |
| 403    | `STAFF_ACCOUNT_UNAVAILABLE` | Account cannot be used                   |
| 403    | `HOSPITAL_ACCESS_REQUIRED`  | Caller does not manage this hospital     |
| 403    | `STAFF_ACCESS_REQUIRED`     | Caller has no staff role                 |
| 403    | `SUPER_ADMIN_REQUIRED`      | Admin changes need a super admin         |
| 403    | `INVALID_REQUEST_ORIGIN`    | POST from another origin                 |
| 404    | `*_NOT_FOUND`               | Hospital or referenced record not found  |
| 409    | `*_CHANGE_CONFLICT`         | Record changed since it was loaded       |
| 409    | `*_SLUG_CONFLICT`           | Identifier already used in this hospital |
| 422    | `*_REVISION_LIMIT`          | Record reached its revision limit        |
| 409    | `LAST_SUPER_ADMIN`          | The only active super admin              |
| 409    | `STAFF_EMAIL_AMBIGUOUS`     | Email belongs to more than one account   |
| 422    | `ADMIN_USER_NOT_ELIGIBLE`   | Account cannot become a hospital admin   |
| 503    | `*_UNAVAILABLE`             | Request could not be completed           |
| 503    | `*_OUTCOME_UNKNOWN`         | Change may or may not have completed     |

### Staff invites

Creating an invite returns `inviteUrl`, a single-use link valid for 48 hours.
Its token travels in the link's fragment, after `#`, so browsers never send it
to the server in an address or a `Referer` header. The invite page sends the
token in a POST body instead. The server stores only the token's SHA-256 hash.

The open and accept endpoints need no session: the token is the credential.
They use the service-role key on the server only, return private, no-store
responses with `Referrer-Policy: no-referrer`, and accept only same-origin
POST requests of up to 1,024 bytes. Accepting takes the email from the invite,
never from the request, and needs a password of 12 characters to 72 bytes.

| Status | Code                           | Meaning                                       |
| ------ | ------------------------------ | --------------------------------------------- |
| 409    | `STAFF_ACCOUNT_EXISTS`         | Email already has an account; use Admins tab  |
| 409    | `STAFF_INVITE_CONFLICT`        | Another invite was created at the same moment |
| 410    | `STAFF_INVITE_UNAVAILABLE`     | Link is unknown, expired, revoked or used     |
| 422    | `WEAK_PASSWORD`                | Supabase refused the password                 |
| 503    | `STAFF_INVITE_OUTCOME_UNKNOWN` | The invite or account may already exist       |

If the database refuses an accepted invite after the account was created, the
server deletes that account again, so no account is left without a role.

### Deleting

Every delete endpoint takes the same body, up to 2,048 bytes:

```json
{ "hospitalId": "…", "recordId": "…", "expectedRevision": 3 }
```

`recordId` is the department, room, test, item or notice ID. To delete a
hospital, `recordId` repeats `hospitalId`. `expectedRevision` is the revision
the editor loaded.

A successful request returns `{ "data": { "status": "deleted" } }`. A record
that something still uses is kept, and the response lists what uses it, using
`departments`, `rooms`, `tests`, `checklistItems`, `notices`, `brokerReports`,
`admins` and `invites`:

```json
{ "data": { "status": "in-use", "usage": { "tests": 4, "notices": 1, "brokerReports": 0 } } }
```

The rules for what blocks a delete are in
[database.md](database.md#staff-access).

| Status | Code                             | Meaning                              |
| ------ | -------------------------------- | ------------------------------------ |
| 400    | `INVALID_STAFF_DELETION`         | Invalid body                         |
| 403    | `SUPER_ADMIN_REQUIRED`           | Caller is not a super admin          |
| 404    | `STAFF_RECORD_NOT_FOUND`         | Hospital or record not found         |
| 409    | `STAFF_RECORD_CHANGED`           | Record changed since it was loaded   |
| 503    | `STAFF_DELETION_UNAVAILABLE`     | Nothing was deleted                  |
| 503    | `STAFF_DELETION_OUTCOME_UNKNOWN` | The record may or may not be deleted |

## Environment

The local environment file contains:

    NEXT_PUBLIC_SUPABASE_URL=
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
    SUPABASE_SECRET_KEY=

Enter actual values only in `.env.local`.

The secret key is privileged. It must remain in server-only modules and
must never use a NEXT_PUBLIC_ variable name.

The committed `.env.example` contains empty values.

Both `.env.local` and `supabase/.temp/` are ignored by Git.

Environment schemas validate configuration when the relevant client is
created. A successful build alone does not prove that a live Supabase
connection is working.

## Generated database types

Generated types live at:

    src/shared/lib/supabase/database.types.ts

The Supabase CLI is not used for this project, so the file is updated by
hand in the same change as each migration. Every new column, function
argument and return type must match the migration exactly.

## Database verification

Run the SQL verification scripts separately in the Supabase SQL Editor.
The full list is in [database.md](database.md). The report tests are:

- supabase/tests/phase-2-report-submission.sql
- supabase/tests/phase-8-report-places.sql

Read each script before running it. These scripts roll back their test
fixtures.

The report SQL test checks permissions, valid categories, invalid inputs,
room ownership, hospital availability, quota exhaustion, hospital quota
separation, and quota expiry. The place test checks known places, a room and
a place together, and another hospital's room.

The quota tests are sequential. They do not constitute a separate
multi-session concurrency test.

Migrations were applied manually through the SQL Editor. Do not assume
that the Supabase CLI migration history has been synchronized with those
manual executions.

## Verification commands

From the project root:

    npm.cmd run format
    npm.cmd run check
    npm.cmd audit

The check script runs TypeScript validation, ESLint, formatting
verification, Vitest, and a production build.

SQL tests and live HTTP checks are separate from npm run check.

## Verified reporting behavior

During development:

- A valid synthetic report returned HTTP 201.
- Its database row was checked and then deleted.
- A follow-up count confirmed that the synthetic report was absent.
- Public report listing returned HTTP 405.
- An invalid category returned HTTP 400.
- An unexpected phone field returned HTTP 400.
- Malformed JSON returned HTTP 400.

## Interface work

Phase 2 implemented the patient backend. Patient screens, search and test
planning followed in Phases 3–6, and staff screens in Phase 7. Phase 8 added
offline reading of pages already opened.

The service worker saves responses from `GET /api/hospitals` and
`GET /api/hospitals/{hospitalId}/tests/{testId}`, the only public data the
browser requests itself, and uses them only when the network fails. Search,
report submission and every `/api/staff` route are never saved. The full rules
are in [phase-8-checklist.md](phase-8-checklist.md).
