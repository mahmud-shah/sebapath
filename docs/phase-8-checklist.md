# Phase 8 — Offline support

Status: In progress. Phases 0–7 are approved.

## Agreed scope

Patients can reopen pages they have already opened while online. Sebapath can
be installed on a phone's home screen. The staff area always requires a
connection.

- Pages already opened are saved automatically: the hospital list, test lists,
  test details and the plan page with the data it loaded.
- Saved pages show that the patient is offline and when the page was saved,
  because prices, timings and notices can change.
- Search needs a connection.
- Reports are never queued. Offline, the form says the report cannot be sent
  and keeps the patient's choice so they can send it once back online.
- Selected tests are kept for the browser tab, so an offline page load does not
  clear the plan.
- No packages are added. The service worker is a hand-written script.

## Parts

- [x] Part A: keep selected tests in `sessionStorage` for the browser tab.
- [ ] Part B: app manifest and icons, so Sebapath can be installed.
- [ ] Part C: service worker with an offline page, saved patient pages and
      saved public data. Requires adding `/sw.js` response headers to
      `next.config.ts`.
- [ ] Part D: offline notice with the saved time, and offline messages for
      reports and search.

## Service worker rules

- Only same-origin `GET` requests are handled.
- Never stored: `/staff`, `/api/staff/*`, report submissions and search.
- Build files under `/_next/static/` are stored on first use and reused,
  because their names change with every build.
- Patient pages and public data are fetched from the network first. A
  successful response replaces the saved copy; the saved copy is used only
  when the network fails.
- A page that was never opened shows the offline page.
- Each saved group has an entry limit, and the oldest entries are removed
  first.

## Final browser acceptance

- [ ] Install Sebapath from the browser and open it from the home screen.
- [ ] Open a hospital, a test list, test details and the plan page, go
      offline, and reopen each of them.
- [ ] Confirm the offline notice and saved time on each saved page.
- [ ] Confirm a page never opened shows the offline page.
- [ ] Confirm the selected tests survive an offline page load and clear when
      the tab is closed.
- [ ] Confirm the report form and search explain that they need a connection.
- [ ] Confirm the staff area is never available offline.
- [ ] Verify Bangla and English, light and dark appearance, and mobile layout.
- [ ] Confirm the browser console has no application errors during these flows.

## Final documentation and repository acceptance

- [ ] Update README and the planning, directory and test details guides.
- [ ] Confirm no credentials or local environment files are staged.
- [ ] Confirm a clean working tree.
- [ ] Receive explicit Phase 8 approval.
