# Phase 6 — Test planning

Status: In progress. Phase 5 is approved.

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
- [x] Provide Bangla and English interfaces.
- [x] Pass 392 automated tests across 45 files.
- [x] Pass type checking, lint, formatting, and production build.
- [x] Complete browser checks for the implemented plan and checklist flows.
- [x] Commit and push the implemented milestones.

## Remaining scope to resolve

- [ ] Define the rules and limitations for suggested visiting order.
- [ ] Implement and test visiting order using available verified data.
- [ ] Define and implement browser-processed sharing through URL fragments.
- [ ] Validate shared plan contents before restoring selection.
- [ ] Document sharing behavior and its privacy limitations.

## Final acceptance

- [ ] Document the completed planning behavior and known limitations.
- [ ] Verify the complete flow in Bangla and English.
- [ ] Verify light, dark, and system appearance.
- [ ] Verify mobile layout, keyboard navigation, and 200% zoom.
- [ ] Run the final quality checks.
- [ ] Confirm no credentials or local environment files are staged.
- [ ] Commit and push final documentation and implementation changes.
- [ ] Confirm a clean working tree.
- [ ] Receive explicit Phase 6 approval.
