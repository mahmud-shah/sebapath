# Phase 10 — First deployment

Status: In progress. Phases 0–9 are approved.

## Agreed scope

Publish the current website at `https://sebapath.tmahmud.tech` on Netlify's
free plan, using the existing Supabase project on its free plan. The
demonstration hospital is removed from the database before the site opens, and
real hospitals are added from the staff area.

- Every response carries a Content-Security-Policy and other security headers.
- Netlify builds with Node.js 24, read from `.nvmrc`.
- Super admins can delete hospitals, departments, rooms, tests, items to bring
  and notices that nothing else uses; deletions are audited.
- The steps and settings for Netlify, the DNS record and Supabase are written
  in [deployment.md](deployment.md).

## Parts

- [x] Part A: security headers, `.nvmrc` and the deployment guide.
- [x] Removal of the demonstration hospital.
- [x] Part B: super admin deletes for hospitals, departments, rooms, tests,
      items to bring and notices, blocked while anything still uses the
      record.
- [ ] Part C: the Netlify project, environment variables, the `sebapath` DNS
      record and the Supabase Site URL.
- [ ] Part D: checks on the live site.

## Final acceptance

- [ ] `https://sebapath.tmahmud.tech` loads over HTTPS, and `http://`
      redirects to it.
- [ ] Pages carry the security headers, and the console shows no
      Content-Security-Policy errors.
- [ ] No demonstration hospital or demo label appears on the live site.
- [x] A super admin can delete an unused record; a used record is kept with
      the list of what uses it; a hospital admin sees no Delete button.
- [ ] With the first verified hospital, the hospital list, tests, test
      details, plan page, search and a broker report work.
- [ ] The installed app reopens saved pages offline.
- [ ] Staff sign-in with the authenticator app, a staff invite and a report
      status change work.
- [ ] Verify Bangla and English, light and dark appearance, and mobile layout
      on a phone.
- [ ] Confirm no credentials or local environment files are staged.
- [ ] Receive explicit Phase 10 approval.
