# Sebapath — সেবাপথ

A Bangla-first, mobile-first diagnostic test navigator for government hospitals in Bangladesh.

Sebapath will help patients and attendants find test preparation instructions, required items, official costs, service locations, timings, and a suggested visiting order.

## Current status

Phase 0: project foundation.

The current application displays a development setup screen. It does not provide verified hospital information or medical instructions.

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
- Supabase PostgreSQL and staff authentication in later phases
- PWA offline support in Phase 8

## Requirements

- Node.js 24.x
- npm
- Git
- VS Code or another code editor

## Local setup

Open a terminal in the project root.

```powershell
npm.cmd ci
```

Use the committed package-lock.json for reproducible dependency installation.

Phase 0 does not require Supabase credentials.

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

| Path                          | Responsibility                                    |
| ----------------------------- | ------------------------------------------------- |
| src/app                       | Next.js routes, root layout and global styles     |
| src/features/setup/components | Phase 0 setup screen and its tests                |
| src/shared/config             | Shared non-secret configuration                   |
| src/shared/i18n               | Bangla and English messages and translation types |
| docs                          | Project checks and documentation                  |

Later phases will introduce the hospitals, tests, search, test-plan, admin and reports features.

Components, hooks, utilities, services and route handlers will have separate files. Shared UI components will be introduced in Phase 3.

## Environment configuration

.env.example documents the supported environment variable names.

Actual local values belong in .env.local, which must not be committed.

Variables beginning with NEXT_PUBLIC are available to browser code. Never use that prefix for database passwords or secret/service-role keys.

The environment template has empty values because no backend connection is required in Phase 0.

## Hospital data and privacy

- Launch with Dhaka Medical College Hospital.
- Every hospital-owned database record will carry hospital_id.
- Additional hospitals must be introduced through data rather than hospital-specific application code.
- Demonstration data must be clearly labeled.
- Hospital prices, preparation instructions, locations and helplines require verification before public use.
- No patient accounts, prescription uploads or personal medical records.
- Shared test plans will use browser-processed URL fragments without server-side plan storage.
- Anonymous broker reports will use structured fields without names, contact details, attachments or free text.

## Implementation workflow

The developer manually creates files, applies changes and runs verification commands.

All further work is saved locally. Git commits and GitHub pushes are not required.

Work proceeds one phase at a time. A later phase cannot begin until the current acceptance checklist passes and the developer explicitly approves it.

Current Phase 0 checklist: docs/phase-0-checklist.md.
