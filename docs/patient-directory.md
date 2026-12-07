# Hospital selection, directory, and search

## Patient flow

1. Open the home page.
2. Choose a hospital.
3. Browse its test directory or submit a search.
4. Open a test card to view its preparation, location, timing, and other details.
5. Use Change hospital to return to hospital selection.

Patients do not need an account.

Hospitals marked as demonstration data display a warning. Their information must not be used for
hospital visits, payments, or test preparation.

## Routes

- `/`: hospital selection.
- `/hospitals/[hospitalId]/tests`: selected hospital's test directory.
- `/hospitals/[hospitalId]/tests/[testId]`: selected test's detail page.
- `/api/hospitals/[hospitalId]/search?q=...`: hospital-specific search API.

The directory accepts `page` and `pageSize` query parameters.

Defaults are page 1 and 20 tests per page. The maximum page size is 50.
Previous and next links preserve the page size and disable automatic
navigation scrolling.

Invalid directory parameters and unavailable hospitals display a not-found
screen. Server failures display a recovery screen.

## Search behavior

Search accepts test names, aliases, departments, and room information.

Input is submitted using the Search button or Enter. Typing alone does not
send a request.

Queries are limited to 80 characters. Empty submissions return to browsing.
Queries containing only punctuation are rejected without a network request.

Normalization handles letter case, spacing, punctuation, and Bangla digits.
The matching engine supports approximate spelling matches.

Banglish matching depends on the aliases entered for each test. It does not
provide unrestricted transliteration or translation.

Results belong to the selected hospital. Browser response validation rejects
records belonging to another hospital.

Search returns up to 20 ranked results. If additional matches exist, the
interface asks the user to narrow the query.

The interface provides loading, empty, error, retry, and clear states.
Clearing search returns keyboard focus to the search input.

Pending requests are cancelled when their results component unmounts.
Late responses from cancelled searches must not replace the current view.

## Browser requests

Public requests omit credentials and use no-store caching.

Requests have a 15-second browser timeout. The existing server database
timeout is 10 seconds.

Responses are validated before display. Invalid JSON, invalid response shapes,
HTTP failures, and network failures are handled as request errors.

## Language and appearance

Search labels, instructions, validation messages, and result states are
available in Bangla and English.

Components use the shared design tokens and support light, dark, and
device-controlled appearance.

Input and buttons use the shared accessible UI components.

## Privacy

Search text and results are not saved to application browser storage.

Search uses an HTTP GET endpoint. Query text is present in the request URL
and may appear in infrastructure request logs.

Users should search using test names, departments, or rooms. Do not enter
patient names, phone numbers, prescription details, or medical histories.

## Verification baseline

At the search interface commit, the project passed:

- TypeScript checking.
- ESLint with zero allowed warnings.
- Prettier checking.
- 222 automated tests across 28 test files.
- Production build.
- npm audit with zero reported vulnerabilities.

Browser and mobile acceptance checks are recorded separately in the Phase 4
checklist.

## Current boundaries

Search text is temporary and clears after a full page reload.
It is not included in the directory page URL.

Directory pages that were opened before can be reopened offline, with a
notice showing when each page was saved. Search needs a connection; offline,
it explains this and keeps the saved test list visible.

Test cards link to the selected test's detail page. Detail behavior is
documented in [test-details.md](test-details.md).

The detail page's back-to-directory link opens the default directory page.
It does not restore a previous page number or search query.

The backend search index is limited to 2,000 active tests per hospital.
Exceeding that limit produces an error rather than incomplete results.
