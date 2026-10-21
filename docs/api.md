# Sebapath API

## Scope

Phase 2 provides hospital directory data, test search, test details,
notices, and anonymous broker reporting.

Patient-facing endpoints require no login.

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

Demo hospital UUID:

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

The room identifier is optional and may be null. A supplied room must
belong to the selected hospital and be active.

Only the category and optional room identifier are accepted. The endpoint
does not accept names, phone numbers, medical details, free text, status,
or a client-selected hospital identifier in the request body.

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

The function:

- Validates the category, active hospital, and optional active room.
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

Regenerate them after applying database schema changes.

The generated type definition must include the submit_broker_report
function. Do not manually invent generated table or function types.

## Database verification

Run the SQL verification scripts separately in the Supabase SQL Editor:

- supabase/tests/phase-1-constraints.sql
- supabase/tests/phase-1-access.sql
- supabase/tests/phase-1-visibility.sql
- supabase/tests/phase-2-report-submission.sql

Read each script before running it. These scripts use transactions and
roll back their test fixtures.

The report SQL test checks permissions, valid categories, invalid inputs,
room ownership, hospital availability, quota exhaustion, hospital quota
separation, and quota expiry.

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

Phase 2 implements backend behavior. Patient screens, language switching,
interactive search, test planning, admin screens, and offline operation
are implemented in their respective later phases.
