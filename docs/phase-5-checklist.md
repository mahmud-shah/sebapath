# Phase 5 acceptance checklist

Mark checks complete only after verification.
Checked items below reflect results already observed during implementation.

## Automated verification

- [x] TypeScript checking passes.
- [x] ESLint passes with zero permitted warnings.
- [x] Prettier checking passes for the implementation.
- [x] All 342 automated tests pass across 38 test files.
- [x] Production build succeeds.
- [x] Updated documentation passes formatting checks.
- [x] A current npm audit result has been reviewed.

## Database

- [x] Map destination fields are available in generated database types.
- [x] phase-5-map-destinations.sql completes successfully.
- [x] A synthetic report submitted through the browser exists in the database.
- [x] The verified synthetic report has been deleted.

## Detail behavior covered by automated tests

- [x] Test cards provide detail navigation.
- [x] Location fields include the ground-floor label.
- [x] Valid room map destinations take priority over hospital destinations.
- [x] Hospital maps provide a fallback when room maps are unavailable.
- [x] Demo hospitals do not expose map links.
- [x] Text directions remain available alongside map links.
- [x] Missing location information is shown explicitly.
- [x] Translation fallback preserves the content language.
- [x] Unknown prices are not described as free.
- [x] Demo prices are not presented as verified.
- [x] Payment locations and verified helpline behavior are covered.
- [x] Preparation, timing, and required-item sections are covered.
- [x] Report validation, pending, success, and error behavior are covered.

## Browser acceptance

- [x] Directory and search cards open the correct test detail.
- [x] The back link opens the hospital directory.
- [x] Invalid and unavailable test URLs show the not-found screen.
- [x] All detail sections are readable in Bangla and English.
- [x] Light, dark, and system appearance work on the detail page.
- [x] Mobile layouts have no horizontal overflow.
- [x] Long names and directions wrap correctly.
- [x] Keyboard focus is visible and controls are reachable.
- [x] The page remains usable at 200% browser zoom.
- [x] The report form displays pending and success feedback in mobile dark mode.
- [x] Empty report submission focuses the category control and shows validation.
- [x] Browser console remains free of application errors during the detail flow.

## Documentation and Git

- [x] README describes the current application and environment requirements.
- [x] Directory documentation includes detail navigation.
- [x] Test detail documentation describes verification and privacy boundaries.
- [x] No credentials or local environment files are staged.
- [x] Documentation changes are committed and pushed.
- [x] Git reports a clean working tree.

## Approval

All acceptance checks passed. Awaiting explicit developer approval.

Approve only after the remaining applicable checks pass and the developer
explicitly states PHASE 5 APPROVED.
