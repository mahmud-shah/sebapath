# Sebapath — সেবাপথ

A Bangla-first, mobile-first diagnostic test navigator for government hospitals in Bangladesh.

Sebapath helps patients and attendants find available diagnostic-test information,
including preparation instructions, required items, official costs, service
locations, and timings. Patients can organize selected tests into a shareable plan.

## Current status

Phases 0–9 are approved. Phase 9 added staff invites. Phase 10 prepares the
first deployment at `https://sebapath.tmahmud.tech`.

The application supports hospital selection, a paginated test directory,
Bangla and English search, test details, and structured broker reporting.

Test details display available preparation instructions, required items,
departments, buildings, floors, rooms, directions, timings, prices, payment
locations, and verified helpline links. Optional verified map destinations
open in Google Maps.

Users can select tests from one hospital, review them on the plan page,
and use a combined packing checklist. Shared checklist items appear once.
Missing, conflicting, or unavailable checklist information is identified.

Test selection is kept for the browser tab and clears when the tab is closed.
Packing ticks reset when leaving the plan page, reloading the checklist,
or changing the selected tests.

Sebapath can be installed from the browser as an app. Pages a patient has
already opened (the hospital list, test lists, test details and the plan page)
open again without internet, with a notice showing when each page was saved.
Search and broker reports need a connection, and the staff area is never
available offline.

Plans containing up to 20 selected tests can be shared through URL fragments.
Recipients preview the available tests and explicitly confirm before replacing
their current selection. Shared links do not include packing ticks.

Tests assigned to the same room are grouped together. Missing, conflicting,
or unavailable location information is identified. Group order follows the
selection order and is not a recommended visiting sequence.

Automatic visiting order is deferred by agreement until structured schedules
and verified sequencing rules are available.

Hospitals are added in the staff area. A new hospital starts hidden from
patients and marked as demonstration data; staff make it visible and remove
the mark once its information is verified. Patients see a warning on any
visible hospital still marked as demonstration data.

Language and light, dark, or system appearance preferences persist locally.

Hospital staff sign in at `/staff` with an authenticator app. A super admin
adds and edits hospitals, adds hospital admins by email and grants super admin
access. A new staff member is invited from a hospital's Admins tab with a
single-use link that works for 48 hours; opening it lets them set a password
and makes them an admin of that hospital. Hospital admins manage only the
hospitals assigned to them.

Staff maintain departments, rooms, tests and verified prices, test search
names, preparation steps, items to bring and notices. They review patient
reports and mark them reviewed, closed or new again. Every change is reviewed
before it is saved, stale edits are rejected, and saves are audited.

A super admin can delete a hospital, department, room, test, item to bring or
notice after confirming. A record that something still uses is kept, and the
editor lists what uses it. Patient reports are never deleted, and every
deletion is audited.

## Delivery plan

1. Build and test the web MVP.
2. Pilot and release the website.
3. Build a native Android app using React Native and Expo.

The website and Android app will share the backend and hospital data. Platform-independent search and planning logic will be kept separate from interface code for later reuse.

Android development is outside the current web implementation phases.

## Technology

- Next.js App Router
- React
- TypeScript with strict checking
- Tailwind CSS
- ESLint and Prettier
- Vitest
- Supabase PostgreSQL and Supabase Auth with multi-factor authentication for staff
- Installable web app with a hand-written service worker for offline pages
- Netlify hosting with a Content-Security-Policy and other security headers

## Requirements

- Node.js 24.x
- npm
- Git
- VS Code or another code editor

## Local setup

Create `.env.local` using the variable names in `.env.example`.

Configure the Supabase project URL and publishable key for hospital data.
Report submission and staff invite acceptance also require the server-only
Supabase secret key.

Use a Supabase project with the required schema applied. Database setup,
the development seed and the removal of demonstration data are documented in
[docs/database.md](docs/database.md).

## Development

```powershell
npm.cmd run dev -- --port 3001
```

Open http://localhost:3001.

Stop the server with Ctrl+C before running a production build.

## Quality checks

```powershell
npm.cmd run check
```

This runs:

1. Next.js route type generation and TypeScript checking.
2. ESLint with zero permitted warnings.
3. Prettier formatting verification.
4. Automated tests.
5. Production build.

Additional commands:

```powershell
npm.cmd run format
npm.cmd test
npm.cmd audit
```

Do not run npm audit fix --force without reviewing the proposed dependency changes.

## Production smoke test

After a successful build:

```powershell
npm.cmd run start -- --port 3001
```

Open http://localhost:3001 and inspect the page and browser console.

## Source organization

| Path                     | Responsibility                                                  |
| ------------------------ | --------------------------------------------------------------- |
| src/app                  | Page routes, API routes, root layout, global styles             |
| src/features/hospitals   | Hospital selection and directory                                |
| src/features/departments | Department data access and types                                |
| src/features/tests       | Test details, instructions, prices, and locations               |
| src/features/test-plan   | Test selection, checklists, plan sharing, and location grouping |
| src/features/search      | Search matching, requests, and interface                        |
| src/features/reports     | Structured report validation, submission, and form              |
| src/features/notices     | Current hospital notices for patients                           |
| src/features/staff-*     | Staff sign-in, roles and hospital information editors           |
| src/features/setup       | Earlier development setup screen                                |
| src/shared/config        | Shared non-secret configuration and design tokens               |
| src/shared/i18n          | Bangla and English messages and localization helpers            |
| src/shared/lib           | HTTP, navigation, and Supabase helpers                          |
| src/shared/preferences   | Language and appearance preferences                             |
| src/shared/ui            | Reusable interface components                                   |
| supabase                 | Database migrations, seed, scripts, and SQL tests               |
| docs                     | Architecture, behavior, and acceptance documentation            |

## Environment configuration

`.env.example` documents the supported variable names:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`

Actual local values belong in `.env.local`, which must not be committed.

Variables beginning with `NEXT_PUBLIC_` are available to browser code.
Never use that prefix for database passwords or secret/service-role keys.

The secret key is used only by server-side report submission and staff
invite acceptance code. The browser reaches both through the application API.

## Hospital data and privacy

- Every hospital-owned database record carries hospital_id.
- Additional hospitals must be introduced through data rather than hospital-specific application code.
- Demonstration data must be clearly labeled.
- Hospital prices, preparation instructions, locations and helplines require verification before public use.
- No patient accounts, prescription uploads or personal medical records.
- Shared test plans use browser-processed URL fragments without server-side plan storage.
- Anyone holding a sharing link can view its selected tests. Links are not encrypted and have no built-in expiry or revocation. Loading a plan sends hospital and test IDs to the application API.
- Anonymous broker reports use structured fields without names, contact details, attachments or free text. Only staff who manage that hospital can read them.

## Implementation workflow

The developer manually creates files, applies changes, and runs verification
commands.

Completed, verified changes are saved in meaningful Git commits and pushed
to GitHub. Credentials and local environment files must not be committed.

Work proceeds one phase at a time. A later phase begins only after the
current acceptance checklist passes and the developer explicitly approves it.

Current checklist: [Phase 10](docs/phase-10-checklist.md).

## Documentation

- [Database](docs/database.md)
- [Deployment](docs/deployment.md)
- [API](docs/api.md)
- [Design system](docs/design-system.md)
- [Hospital directory and search](docs/patient-directory.md)
- [Test details and reporting](docs/test-details.md)
- [Test planning and sharing](docs/test-planning.md)
