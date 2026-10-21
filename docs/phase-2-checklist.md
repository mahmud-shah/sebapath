# Phase 2 acceptance checklist

Phase 2: Backend and API Layer

Complete every applicable check before approving this phase.
A successful commit or push does not replace verification.

## Application checks

1. [ ] npm.cmd run check completes with no errors or warnings.
2. [ ] All automated tests pass; the current baseline is 165 tests.
3. [ ] npm.cmd audit reports zero vulnerabilities.
4. [ ] The production server starts on port 3001 without errors.
5. [ ] The existing homepage still renders correctly on desktop and mobile,
       displays intact Bangla text, and has no browser console errors.

## Directory and search checks

6. [ ] The hospitals endpoint returns the demonstration hospital with
       is_demo set to true.
7. [ ] Departments, tests, and test details return the expected hospital's
       public data.
8. [ ] Test pagination handles populated and empty pages correctly.
9. [ ] Missing or invalid resources produce the expected 400 or 404
       response without exposing database errors.
10. [ ] Notices respect their publication window and pagination.
11. [ ] Search works with the seeded Bangla, English, and Banglish aliases.
12. [ ] Typo search works, and room 101 is not confused with room 201.
13. [ ] Invalid and repeated query parameters are rejected.

## Database and reporting checks

14. [ ] The Phase 1 constraint, access, and visibility SQL tests pass.
15. [ ] The Phase 2 report submission SQL test passes, including execution
        permissions, room ownership, quota exhaustion, and quota expiry.
16. [ ] SQL test fixtures are rolled back.
17. [ ] Generated database types include submit_broker_report.
18. [ ] A valid live report returns HTTP 201 and creates the expected row.
19. [ ] The synthetic live report is deleted and its remaining count is zero.
20. [ ] GET on the reports endpoint returns HTTP 405.
21. [ ] Invalid categories, unexpected fields, and malformed JSON return
        HTTP 400.
22. [ ] Automated tests cover unsupported content types, oversized bodies,
        invalid UTF-8, mapped database failures, and unexpected failures.

## Configuration and documentation checks

23. [ ] The secret key is used only by server-only code and has no
        NEXT_PUBLIC_ prefix.
24. [ ] .env.local and supabase/.temp/ remain ignored by Git.
25. [ ] .env.example contains empty configuration values, not credentials.
26. [ ] docs/api.md accurately describes the implemented endpoints,
        demonstration data, operating limits, and verification steps.
27. [ ] git diff --cached --check reports no whitespace errors before commit.
28. [ ] The documentation commit is pushed and the working tree is clean.

## Operating limits

- Search currently supports up to 2000 indexed tests per hospital.
- Search returns up to 20 matches per request.
- Banglish matching relies on maintained aliases.
- Report submissions share a limit of 60 per hospital per rolling minute.
- Report submissions are not idempotent and must not be automatically
  retried after an uncertain outcome.
- Separate multi-session report concurrency testing has not been performed.
- Hospital data remains demonstration data until independently verified.

## Approval

Do not begin Phase 3 until every acceptance item passes and the user
explicitly replies:

    PHASE 2 APPROVED
