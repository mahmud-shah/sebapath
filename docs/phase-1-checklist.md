# Phase 1 acceptance checklist

Status: pending verification.

Mark an item complete only after observing its result.

## Database setup

- [ ] 1. All five migration files exist in `supabase/migrations`.
- [ ] 2. All five migrations ran successfully in the documented order.
- [ ] 3. The seed ran successfully once.
- [ ] 4. The eleven application tables exist and have row-level security enabled.
- [ ] 5. Seed record counts match `docs/database.md`.
- [ ] 6. The seeded hospital is marked as demonstration data.
- [ ] 7. Seeded prices and clinical requirements remain unknown where unverified.
- [ ] 8. No real patient information or credentials appear in seed files.

## Database tests

- [ ] 9. The complete constraints script passes.
- [ ] 10. Constraints cleanup returns zero fixture hospitals and six demo tests.
- [ ] 11. The complete access-control script passes.
- [ ] 12. Access cleanup returns zero fixture hospitals, zero fixture users and six demo tests.
- [ ] 13. The complete visibility script passes.
- [ ] 14. Visibility cleanup returns an active hospital, six active demo tests and zero fixture notices.
- [ ] 15. No temporary test user or admin membership remains.

## Security

- [ ] 16. Anonymous visitors cannot modify directory records.
- [ ] 17. Anonymous visitors cannot read private reports.
- [ ] 18. Ordinary signed-in users have no hospital admin access.
- [ ] 19. Admin writes are restricted to their assigned hospital.
- [ ] 20. Admins cannot assign themselves hospital memberships.
- [ ] 21. Revoked admin memberships no longer grant access.
- [ ] 22. `sebapath_private` is not an exposed Data API schema.
- [ ] 23. No secret or service-role key is staged in Git.

## Application checks

- [ ] 24. `npm.cmd run check` passes without errors or warnings.
- [ ] 25. `npm.cmd audit` reports zero vulnerabilities.
- [ ] 26. The production website opens without browser console errors.
- [ ] 27. The existing setup page remains readable at mobile width.
- [ ] 28. Bangla text renders correctly.

## Documentation and delivery

- [ ] 29. Database setup, security and migration tracking are documented.
- [ ] 30. All test results have been reviewed; unresolved failures are fixed.
- [ ] 31. The verified Phase 1 changes are committed with a meaningful message.
- [ ] 32. The commit is pushed and the Git working tree is clean.
- [ ] 33. The user explicitly replies `PHASE 1 APPROVED`.
