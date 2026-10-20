# Phase 0 acceptance checklist

All items must pass before Phase 0 approval.

1. Node.js reports version 24.x, and npm and Git are available.
2. The dependency audit reports zero vulnerabilities.
3. TypeScript checking passes without errors.
4. ESLint passes with zero errors and warnings.
5. Prettier formatting verification passes.
6. All four setup-screen tests pass.
7. The production build completes without errors or warnings.
8. The production setup page opens and refreshes successfully.
9. The browser tab displays সেবাপথ, and Bangla characters render correctly.
10. The page fits widths 320, 390 and 768 CSS pixels without horizontal scrolling, overlap or clipping.
11. The page remains usable at 200% browser zoom.
12. The production browser console has no errors or warnings.
13. The development notice is visible, and no hospital details are presented as verified information.
14. No patient input or backend credentials are required to use the setup screen.
15. The environment template and README are present and accurate.
16. Git excludes node_modules, .next, local environment files and TypeScript build caches.
17. The source follows the agreed file separation and keeps interface text in translation files.
18. The verified foundation and documentation are committed and pushed, with a clean working tree.

Database connectivity, patient features, admin authentication and offline behavior are checked in their respective later phases.

Phase 0 remains pending until every applicable check passes and the developer replies PHASE 0 APPROVED.
