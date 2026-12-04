# Phase 9 — Staff invites

Status: In progress. Phases 0–8 are approved.

## Agreed scope

A super admin invites a new staff member to one hospital with a single-use
link, sent by the super admin through any messaging app. No email service is
connected.

- The invite names an email and a hospital and expires after 48 hours.
- The link carries a random token; only its SHA-256 hash is stored.
- Opening the link shows the email and hospital and asks for a password.
- The server creates the account with the service-role key, then the
  database makes it an admin of the invited hospital in one audited step.
- The new staff member signs in at `/staff` and sets up the authenticator
  app, as every staff member does.
- An email that already has an account is assigned through the Admins tab.
- Pending invites are listed per hospital and can be revoked.

## Parts

- [x] Part A: invite table, functions, SQL tests and database types.
- [x] Part B: server services and API routes for creating, listing, revoking,
      opening and accepting invites.
- [ ] Part C: invite form and pending list in the Admins tab, and the invite
      acceptance page.
- [ ] Part D: documentation.

## Final acceptance

- [ ] Run the migration and the Phase 9 SQL test in the Supabase SQL Editor.
- [ ] Invite a new email, open the link in a private window, set a password,
      sign in and set up the authenticator app.
- [ ] Confirm the new staff member manages only the invited hospital.
- [ ] Confirm an expired, revoked or used link shows that it is unavailable.
- [ ] Verify Bangla and English, light and dark appearance, and mobile layout.
- [ ] Confirm no credentials or local environment files are staged.
- [ ] Receive explicit Phase 9 approval.
