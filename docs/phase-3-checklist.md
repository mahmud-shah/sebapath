# Phase 3 acceptance checklist

Phase 3: Shared UI System and i18n

Mark items complete only after verification. Earlier verified results
count unless a later change affects them.

## Automated checks

1. [ ] npm.cmd run check completes without errors or warnings.
2. [ ] All 181 tests across 22 test files pass.
3. [ ] npm.cmd audit reports zero vulnerabilities.
4. [ ] The production server starts without errors.

## Languages and preferences

5. [ ] Bangla is the default language.
6. [ ] Switching language translates the page and preference controls.
7. [ ] Document language and browser-tab title follow the selected language.
8. [ ] Language selection survives a reload when storage is available.
9. [ ] Light, dark, and system appearance modes work.
10. [ ] An explicit appearance selection survives a reload.
11. [ ] System mode follows device appearance changes.
12. [ ] Preference changes synchronize between open tabs.
13. [ ] Automated tests confirm safe handling of corrupted or blocked storage.
14. [ ] Saved appearance does not produce a noticeable opposite-theme flash
        during the tested reload.

## Typography and layout

15. [ ] Bengali and Latin font requests succeed from the application origin.
16. [ ] Bangla text has no missing characters or clipped vowel marks.
17. [ ] Both languages fit at 320px and 375px widths without horizontal
        scrolling or overlapping controls.
18. [ ] Light and dark themes remain readable on mobile and desktop.
19. [ ] Content remains usable at 200% browser zoom.
20. [ ] The theme selector uses the stronger muted-text border color.

## Keyboard and accessibility

21. [ ] The first Tab press reveals the skip link.
22. [ ] Activating the skip link moves focus to the main content.
23. [ ] The brand link returns to the application root.
24. [ ] Language buttons and the theme selector work with the keyboard.
25. [ ] Keyboard focus indicators remain visible.
26. [ ] Interactive controls retain their 48px minimum height.
27. [ ] The page has one main landmark and one primary heading.
28. [ ] Reduced-motion rules remain enabled.
29. [ ] The browser console contains no errors or hydration warnings.

## Shared components and documentation

30. [ ] Input tests verify labels, Bangla entry, error associations,
        disabled behavior, and resolved errors.
31. [ ] StatusMessage tests verify static content, live-region behavior,
        and keyboard activation of an action.
32. [ ] Shared components contain no hospital-specific instructions or prices.
33. [ ] docs/design-system.md matches the implemented components and behavior.
34. [ ] Only intended files are staged and git diff --cached --check is clean.
35. [ ] The final Phase 3 changes are committed, pushed, and the working tree
        is clean.

## Scope boundaries

This phase establishes the reusable interface foundation.

Hospital selection and the test directory begin in Phase 4.

Components that are not yet connected to feature screens need visual
integration checks when those screens are implemented.

This checklist does not certify full WCAG conformance. Application-wide
screen-reader, real-device, performance, and accessibility QA remain
required before release.

## Approval

Do not start Phase 4 until every Phase 3 acceptance item passes and the
user explicitly replies:

    PHASE 3 APPROVED
