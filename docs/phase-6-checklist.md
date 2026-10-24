# Phase 6 — Test planning

Status: Implementation complete within the revised scope; final acceptance
pending. Phases 0–5 are approved.

## Agreed scope

Phase 6 includes test selection, plan review, a combined packing checklist,
shared-plan links with confirmation, and tests grouped by location.

Automatic visiting order is explicitly deferred by agreement until
structured schedules and verified sequencing rules are available.

This is a scope deferral, not a completed visiting-order implementation.

## Implemented and verified

- [x] Select and remove tests from detail pages.
- [x] Select and remove tests from directory and search cards.
- [x] Keep each plan scoped to one hospital.
- [x] Require confirmation before clearing the entire selection.
- [x] Preserve selection during client-side navigation.
- [x] Explain that full page reloads clear selection.
- [x] Display selected tests on /plan.
- [x] Validate loaded test identities against the requested hospital and test.
- [x] Support loading, retry, removal, and empty states.
- [x] Combine checklist items by item ID.
- [x] Show shared items once and identify their associated tests.
- [x] Identify missing, conflicting, and failed checklist information.
- [x] Support packing checkboxes and a count of listed items packed.
- [x] Preserve packing ticks when switching language.
- [x] Explain and test when packing ticks reset.
- [x] Encode and validate shared plans through URL fragments.
- [x] Limit sharing to 1–20 unique tests from one hospital.
- [x] Provide clipboard copying with a manual-copy fallback.
- [x] Preview and validate all shared tests before confirmation.
- [x] Require explicit confirmation before replacing selection.
- [x] Preserve selection when a shared plan is dismissed.
- [x] Cancel outdated previews and ignore late responses.
- [x] Group tests by assigned room ID.
- [x] Identify missing, conflicting, and failed location information.
- [x] Display demonstration-data notices for demo locations.
- [x] Explain that location grouping is not a visiting sequence.
- [x] Provide Bangla and English interfaces.
- [x] Pass 466 automated tests across 54 files.
- [x] Pass type checking, lint, formatting, and production build.
- [x] Commit and push the implementation milestones.

## Final browser acceptance

- [ ] Verify the complete selection, checklist, sharing, and location flow in Bangla and English.
- [ ] Verify light, dark, and system appearance.
- [ ] Verify mobile layout without horizontal overflow.
- [ ] Verify keyboard access and visible focus.
- [ ] Verify usability at 200% browser zoom.
- [ ] Verify shared-plan confirmation and dismissal in a new tab.
- [ ] Verify location links open the corresponding test details.
- [ ] Confirm the browser console has no application errors during these flows.

## Final documentation and repository acceptance

- [ ] Review README and test-planning documentation for current behavior.
- [ ] Document sharing privacy, memory-only selection, and checklist resets.
- [ ] Record automatic visiting order as deferred, not implemented.
- [ ] Confirm the latest implementation quality checks passed.
- [ ] Check formatting and whitespace after documentation edits.
- [ ] Confirm no credentials or local environment files are staged.
- [ ] Commit and push final documentation.
- [ ] Confirm a clean working tree.
- [ ] Receive explicit Phase 6 approval.
