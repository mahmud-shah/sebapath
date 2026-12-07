# Test details and reporting

## Patient flow

Patients open a test from the hospital directory or search results.

The detail page presents available:

- Test names and explanation.
- Preparation instructions and fasting requirements.
- Department, building, floor, room, and landmarks.
- Text directions and optional verified map links.
- Operating, sample collection, and report delivery timings.
- Token and appointment requirements.
- Required items.
- Price information and verification details.
- Payment location and directions.
- Verified hospital helpline.
- Structured broker reporting form.

Patients do not need an account.

## Routes and data

The page route is `/hospitals/[hospitalId]/tests/[testId]`.

The existing JSON endpoint is
`/api/hospitals/[hospitalId]/tests/[testId]`.

The page loads detail data on the server through the public data-access
service. The browser does not receive the Supabase secret key.

Hospital and test identifiers are validated. Unavailable tests display the
not-found screen. Loading and server-error states have dedicated interfaces.

Data access is scoped to the selected hospital and subject to public
database access policies.

## Unknown and demonstration information

Missing information is displayed as unavailable. It must not be replaced
with invented preparation instructions, timings, prices, or locations.

A missing boolean is not treated as an explicit no.
An unknown price is not described as free.

Hospitals marked as demonstration data display a warning. Their prices are not
presented as official prices, and they do not expose map or helpline links.

Synthetic coordinates used in automated tests are fixtures, not real
hospital destinations.

## Language and appearance

Interface messages support Bangla and English.

When localized content is missing, the available translation is used and
marked with its actual language.

The page uses the shared design system and persistent language and
appearance preferences.

## Locations and directions

The page displays department, building, floor label, room number, and
landmarks when available.

Ground-floor information is preserved.

Text directions remain visible when a map link is available. If directions
are missing, the page explicitly states that they are unavailable.

## Google Maps destinations

A map destination requires valid coordinates, a supported destination type,
and a valid verification timestamp.

The interface prefers a valid room-associated building or entrance
destination. Otherwise, it falls back to a valid hospital destination.

The link label identifies whether the destination is a hospital, building,
or entrance. The selected destination's verification date is displayed.

Maps open only after the user activates an external link. No embedded map
or device geolocation request is used.

The external link uses a new tab, `noopener noreferrer`, and a no-referrer
policy. Google Maps operates under its own privacy practices.

A map pin does not provide an indoor floor or room route. Patients still
need the displayed indoor location information and text directions.

Database verification metadata records a verification claim; the
application does not independently establish that the coordinates are
correct. Real destinations require human verification before publication.

## Preparation, timings, and items

The page displays stored preparation instructions in their configured order.

Fasting, token, and appointment requirements distinguish yes, no, and
unknown values.

Operating hours, sample collection hours, and report delivery information
are displayed as authored text. The application does not calculate medical
preparation instructions or guarantee service availability.

Required items are informational. An interactive personal checklist and
visit planning are outside this phase.

## Prices and payment locations

Recorded prices are formatted in BDT.

A verified price requires a consistent amount and cost type, a non-empty
source, and a valid verification timestamp.

A recorded amount without complete verification metadata is clearly marked
unverified. Unknown or inconsistent prices are not presented as free.

Verification metadata does not guarantee that a price remains current.
Hospital data must be maintained and checked before real-world use.

The payment section displays the stored payment location and directions.
It reminds users to follow the official payment procedure and obtain a
receipt.

## Helplines

A call link requires a non-demo hospital, an accepted phone-number format,
and a valid verification timestamp.

Missing or unverified numbers do not produce a call link.

The same rules decide where else the helpline appears. A hospital's test
directory shows the call link above its notices. The hospital list shows the
number as text on the hospital card, because the whole card is already a
link to the directory.

Phone-number validation checks formatting, not ownership or current
availability. Real helplines require human verification.

## Report form

The form accepts one category:

- Broker solicitation.
- Overcharging.
- Unofficial payment.

The place is optional and defaults to unspecified. The user may choose the
current test's room, a common place (main gate, ticket counter, payment
counter, pharmacy, corridor or waiting area, outside the hospital) or another
room of the hospital. The other rooms are sorted by name in the selected
language. If the hospital's rooms cannot be loaded, the common places and the
test's room are still offered.

The form has no name, phone, medical-history, attachment, or free-text field.
Unknown request fields are rejected.

Reports are submitted to
`/api/hospitals/[hospitalId]/reports`.

The server validates requests and applies database submission limits.
Public report listing is not available. Staff who manage the hospital review
reports in the Reports tab at `/staff`.

## Submission feedback

The form validates the category before submission.

While a request is pending, controls are disabled and a submitting message
is displayed.

A confirmed successful response replaces the form with a receipt and report
reference. Focus moves to the receipt.

Success means the report was saved. It does not mean the report has been
reviewed or resolved.

Rate limits, rejected input, and unavailable hospitals have specific
feedback.

Timeouts, network failures, and unconfirmed responses may occur after the
server has saved a report. The interface warns that retrying could create a
duplicate.

The browser does not automatically retry report submissions. Cancelling a
request does not undo a server-side write.

The receipt and form state are not persisted across page reloads.
Preventing repeated clicks during one submission is not permanent
deduplication across visits.

## Privacy boundaries

The form does not request personal or medical information.

No patient account is required. This does not imply that hosting providers
cannot retain ordinary connection or request metadata.

Report references do not provide a public report-reading endpoint.

## Freshness and navigation

The displayed test update time comes from the test record's `updated_at`.

It is not an aggregate verification timestamp for every related record.
Prices, map destinations, and helplines have their own verification fields.

Displayed dates use the Asia/Dhaka timezone.

The back-to-directory link opens the default directory page. Previous
search text and pagination state are not restored by that link.

A test details page that was opened before can be reopened offline, with a
notice showing when it was saved. Offline, the report form does not send: it
explains that the report was not sent and keeps the selected category and
place.

## Verification baseline

At the location-test milestone:

- 342 automated tests passed across 38 test files.
- TypeScript, ESLint, and formatting checks passed.
- The production build succeeded.
- A browser report submission was verified in the database.
- That synthetic report was deleted after verification.

Tests cover map destination selection, demo restrictions, missing location
information, translation fallback, prices, payment locations, helplines,
instructions, and report submission behavior.

Remaining acceptance checks are tracked in
[phase-5-checklist.md](phase-5-checklist.md).
