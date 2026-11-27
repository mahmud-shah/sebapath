# Phase 7 — Staff administration

Status: In progress. Phases 0–6 are approved.

## Agreed scope

Phase 7 gives hospital staff a secure way to maintain hospital information.
Staff sign in with multi-factor authentication. A super admin manages every
hospital and assigns hospital admins; a hospital admin manages the hospitals
they are assigned to.

The work is delivered in parts:

- Part A: departments, rooms and test details
- Part B: test aliases
- Part C: preparation steps and checklist items
- Part D: notices

## Implemented and verified

Staff access:

- [x] Sign in with email and password.
- [x] Set up an authenticator app, with a manual key fallback.
- [x] Recover an unfinished authenticator setup.
- [x] Require an authenticator code before any staff data is shown.
- [x] Refresh staff sessions through cookies on every staff request.
- [x] Show the caller's role and managed hospitals.
- [x] Bootstrap the first super admin once, as `postgres`.
- [x] Audit super admin changes and protect the last super admin.
- [x] Let a super admin assign and revoke hospital admins.
- [x] List each hospital's admins by email and add an admin by email.
- [x] Find super admins by email instead of by user ID.
- [x] Let a super admin grant and revoke super admin access.
- [x] Let a super admin add hospitals and edit their details, helpline, map
      location, demonstration status and visibility.
- [x] Reject role changes and saves that race with a revocation.

Part A, hospital information:

- [x] List the hospitals the caller manages.
- [x] Organize each hospital into Departments, Rooms and Tests tabs.
- [x] Create and edit departments.
- [x] Create and edit rooms, including verified map locations.
- [x] Create and edit tests: department, test and payment rooms, timings,
      requirements and price.
- [x] Verify test prices with the server clock when staff confirm them.
- [x] Keep or clear an earlier price verification by the database rule, and
      explain the result before saving.
- [x] Review every change before it is saved.
- [x] Reject stale edits through database-maintained revisions.
- [x] Treat an unconfirmed save result as unknown and never retry it.
- [x] Audit every department, room and test save.
- [x] Revoke direct table writes for departments, rooms and tests.
- [x] Provide Bangla and English interfaces.
- [x] Pass 2,806 automated tests across 122 files.
- [x] Pass type checking, lint, formatting and production build.
- [x] Pass the Phase 7 SQL tests in the Supabase SQL Editor.
- [x] Commit and push each milestone.

## Remaining

- [x] Part B: manage test search names (aliases).
- [x] Part C: manage preparation steps, items to bring and the items each test
      links.
- [x] Part D: manage notices, with a server-clock start and Dhaka-time
      scheduling.
- [x] Review patient reports in each hospital's Reports tab: filter by status
      with counts, mark reviewed, close or reopen, and load older reports.
- [x] Audit report status changes and revoke direct report writes.

## Final browser acceptance

- [ ] Verify sign-in, authenticator setup and sign-out in Bangla and English.
- [ ] Verify creating and editing a department, room and test.
- [ ] Verify price verification is kept, removed and set as the review states.
- [ ] Verify a hospital admin cannot see or change another hospital.
- [ ] Verify granting and revoking super admin access, including the last super
      admin refusal.
- [ ] Verify adding a hospital and editing its details as a super admin, and
      that a hospital admin sees no add or edit actions.
- [ ] Verify the Admins tab: add an admin by email, revoke and restore access,
      and that a hospital admin does not see the tab.
- [ ] Verify the Reports tab as a hospital admin and a super admin: submit a
      demo report, mark it reviewed, close it, reopen it and load older
      reports.
- [ ] Verify light, dark and system appearance.
- [ ] Verify mobile layout without horizontal overflow.
- [ ] Verify keyboard access and visible focus.
- [ ] Verify usability at 200% browser zoom.
- [ ] Confirm the browser console has no application errors during these flows.

## Final documentation and repository acceptance

- [x] Update the database guide with every migration and the staff model.
- [x] Document the staff API endpoints.
- [ ] Review README and documentation after Parts B–D.
- [ ] Confirm no credentials or local environment files are staged.
- [ ] Confirm a clean working tree.
- [ ] Receive explicit Phase 7 approval.
