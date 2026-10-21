# Phase 4 acceptance checklist

Only mark an item complete after verifying it.

## Automated verification

- [ ] TypeScript checking passes.
- [ ] ESLint passes without errors or warnings.
- [ ] Prettier checking passes.
- [ ] All 222 automated tests pass.
- [ ] Production build succeeds without errors or warnings.
- [ ] The most recent npm audit reports zero vulnerabilities.

## Hospital selection and directory

- [ ] The home page displays the available hospital.
- [ ] The demo warning is visible on selection and directory screens.
- [ ] Selecting the hospital opens its directory.
- [ ] Change hospital returns to the selection screen.
- [ ] The directory displays Bangla and English test names.
- [ ] With pageSize=2, next and previous navigation work across the six demo tests.
- [ ] Previous is unavailable on the first page.
- [ ] Next is unavailable on the final page.
- [ ] Pagination preserves pageSize and does not jump to the page top.
- [ ] An invalid hospital ID displays the not-found screen.

## Search

- [ ] Typing alone sends no search request.
- [ ] The Search button submits the query.
- [ ] Enter submits the query after text composition is complete.
- [ ] `cbc` finds the CBC demo test.
- [ ] `সিবিসি` finds the CBC demo test.
- [ ] `rokter cbc` finds the CBC demo test.
- [ ] `xrsy` finds the X-ray demo test.
- [ ] Department and room searches match the configured demo data.
- [ ] Search finds tests outside the current directory page.
- [ ] A query with no match displays the translated empty state.
- [ ] Punctuation-only input displays a validation error.
- [ ] Clearing search restores the current directory page.
- [ ] Clearing search returns focus to the input.
- [ ] Pagination is hidden while search results are displayed.
- [ ] A failed search displays an error and a working retry action.
- [ ] Cancelling or replacing a search does not display stale results.

## Appearance and accessibility

- [ ] Bangla and English labels and messages render correctly.
- [ ] Language changes work while search results are visible.
- [ ] Light, dark, and device appearance settings work.
- [ ] Mobile screens have no horizontal overflow.
- [ ] Long test names wrap without covering controls.
- [ ] Keyboard navigation reaches all interactive controls.
- [ ] Keyboard focus is visible.
- [ ] Search controls remain usable at 200% browser zoom.
- [ ] Browser console contains no application errors or warnings.

## Documentation and Git

- [ ] Patient directory documentation describes current behavior.
- [ ] No credentials or local environment files are staged.
- [ ] The documentation commit is pushed.
- [ ] Git reports a clean working tree.

## Approval

Approve Phase 4 only after every applicable check above passes.
Work assigned to later phases is documented in patient-directory.md.
