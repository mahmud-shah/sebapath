# Test planning and sharing

## Scope

The plan page supports hospital-scoped test selection, a combined packing
checklist, shared-plan links, and location grouping.

Automatic visiting order is deferred by agreement. Location grouping does not
fulfil or replace a recommended visiting-sequence feature.

Hospitals marked as demonstration data display a warning, and their data must
not be used for real hospital visits, payments, or test preparation.

## Test selection

Users can add or remove tests from directory cards, search results, and test
detail pages.

A plan belongs to one hospital. Adding a test from another hospital does not
silently replace the existing selection. Clearing the entire selection
requires confirmation.

Selection is kept for the browser tab in `sessionStorage`, so it survives
page reloads, including offline page loads. It holds only the hospital ID and
ordered test IDs, is checked when it is read back, and is cleared when the tab
is closed. A browser that restores closed tabs may restore it with the tab.
When storage is unavailable, the selection works in memory and clears on a
full page reload.

A plan page opened online, with the test details it loaded, can be reopened
offline. Opening it offline for the first time shows the offline page.

The /plan page loads selected tests and validates their identities against
the requested hospital and test IDs. Failed loads provide retry and removal
controls.

## Combined packing checklist

Checklist items are combined by item ID. Shared items appear once, with their
associated tests identified.

Missing items, conflicting item records, and failed requests are identified.
An incomplete checklist must not be presented as complete merely because
every displayed item has been ticked.

Packing ticks are local interface state. They reset when leaving the plan
page, reloading the checklist, or changing the selected tests. Switching
language preserves the ticks.

## Creating a sharing link

Sharing supports between 1 and 20 unique selected tests from one hospital.

The link contains a version number, hospital ID, and ordered test IDs in a
URL fragment beginning with #plan=. It does not contain test names, packing
ticks, or patient details.

Oversized selections are not silently truncated.

Users create a link and explicitly request copying. If clipboard access
fails, the displayed link remains available for manual selection and copying.

Changing the selection discards a previously generated link from the
sharing controls. Switching language preserves it.

A localhost link requires the application to be running on the recipient's
own computer at that address. Sharing between users requires an accessible
deployment URL.

## Opening a shared plan

The browser validates the fragment format, version, identifiers, uniqueness,
test count, and length before loading a preview.

Every requested test must load successfully and match the requested hospital
and test identity before confirmation becomes available.

Opening a link does not automatically replace the current selection.

Confirmation replaces the selection in one action. Dismissal preserves the
current selection. Both remove the handled fragment from the address bar.

Pending preview requests are cancelled when dismissed or superseded.
Late responses must not restore an old preview or change the selection.

The imported selection is kept for the tab like any other selection. Keep
the original sharing link to open the plan in another tab or browser.

## Sharing privacy and limitations

There is no server-side shared-plan record.

URL fragments are processed in the browser and are not included in the
initial HTTP request. However, preview and plan loading request hospital
and test IDs through the application API.

Anyone holding the link can view the selected tests. The encoded identifiers
are not encryption. The link has no built-in expiry, access control, or
revocation mechanism.

Links may remain in browser history, copied text, or messaging applications.
Share them only with intended recipients.

A previously valid link may stop loading if its hospital or tests become
unavailable. The interface does not silently import a partial preview.

## Tests by location

Tests are grouped by assigned room ID, not by matching room names.

Groups follow the first appearance of each room in the selected tests.
Tests within each group preserve selection order.

Available room names, buildings, floors, room numbers, and directions are
displayed with language fallback where appropriate.

A room ID without available related room details is treated as missing
location information in the display.

Conflicting records for a shared room produce a warning. Disputed room
details are withheld while links to the associated tests remain available.

Failed requests produce an incomplete-data notice. Successful records
remain visible, and location information can be reloaded.

Demonstration records display a warning.

## Deferred visiting-order feature

Location grouping is not an optimized route, appointment schedule, or
required test sequence.

Current timing fields are free-text descriptions. They are not parsed into
an automatic schedule. Map verification does not establish a test sequence.

Future visiting-order work requires a defined data model and verification
workflow, including structured service schedules and applicable sequencing
constraints. Route optimization would also require suitable travel and
accessibility information.

Missing information must remain explicit. Selection order, room numbers,
floor numbers, or fasting flags alone must not be presented as verified
hospital sequencing guidance.

## Verification

The latest implementation check passed 466 automated tests across 54 files,
along with type checking, lint, formatting, and the production build.

Automated coverage includes selection, checklist combination, sharing
validation, preview confirmation and cancellation, location requests,
room grouping, incomplete-data handling, and bilingual interfaces.

Final browser acceptance and phase approval are tracked separately in
phase-6-checklist.md.
