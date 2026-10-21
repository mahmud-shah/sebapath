# Sebapath design system

## Purpose

Provide a consistent, readable interface for patients and attendants using
government hospitals.

The interface is Bangla-first, mobile-first, and designed around clear
instructions, familiar controls, and restrained decoration.

The development screen is not the finished hospital directory.

## Design tokens

The shared source for colors, typography, spacing, radii, content widths,
and transition settings is:

    src/shared/config/design-tokens.css

Global element defaults, keyboard focus outlines, and reduced-motion
rules are defined in:

    src/app/globals.css

Component-specific styles belong in their CSS modules.

Use semantic tokens instead of introducing unrelated color values.

## Typography

Font package:

    @fontsource-variable/noto-sans-bengali@5.3.0

Font family:

    Noto Sans Bengali Variable

The root layout imports the package's wght.css entry. The build serves
font files from the application's own origin.

The font covers the application's Bangla and English text. Device fonts
remain available as fallbacks.

The font uses swap loading, so fallback text can appear while uncached
font files load.

Development inspection showed two requested subsets, Bengali and Latin,
with a combined resource size of approximately 133 KB. A cached reload
transferred zero font bytes. This is not a measurement of the entire
application bundle or an uncached network performance test.

Do not add letter spacing to Bangla text without checking its rendering.

## Languages

Translation files:

    src/shared/i18n/bn.ts
    src/shared/i18n/en.ts

Shared translation types:

    src/shared/i18n/types.ts

Dictionary lookup:

    src/shared/i18n/get-messages.ts

All patient-facing interface text belongs in translation files or comes
from the hospital dataset.

Test fixtures may contain literal text.

The server renders Bangla initially. A saved language preference is
applied after hydration.

Language switching updates the visible interface, document language,
and browser-tab title. The server-generated metadata description remains
the default Bangla description.

## Preferences

Configuration:

    src/shared/config/preferences.ts

Preference storage key:

    sebapath.ui-preferences.v1

Stored values contain only:

- locale: bn or en
- theme: light, dark, or system

The preference provider is mounted in the root layout.

The store uses useSyncExternalStore with a stable server snapshot.
It listens for changes in the current tab and storage events from other
tabs.

Corrupted stored values fall back to supported defaults.

When storage is blocked, controls retain their selections in memory for
the current page session. Persistence across reloads is unavailable in
that situation.

No patient details or test selections are stored by this preference
module.

## Themes

Supported modes:

- Light
- Dark
- Use device setting

System mode listens for changes to the device's color preference.

Explicit light or dark selection overrides the device setting.

A small initialization script applies the saved theme before page
content renders. If storage access fails, the stylesheet can follow the
device preference.

The root HTML element allows the theme attribute to differ during
hydration. This does not suppress hydration warnings throughout the
application.

## Shared components

| Component           | Responsibility                                            |
| ------------------- | --------------------------------------------------------- |
| Container           | Consistent page width and horizontal padding              |
| PageShell           | Header, main landmark, optional footer, and content width |
| AppHeader           | Brand link and optional controls                          |
| SkipLink            | Keyboard access directly to the main content              |
| PreferencesControls | Language and appearance controls                          |
| LanguageToggle      | Explicit Bangla and English selection                     |
| ThemeSelect         | Light, dark, and system selection                         |
| Button              | Primary and secondary button appearance                   |
| Card                | Default and notice surfaces                               |
| Input               | Labelled input with optional hint and error               |
| Select              | Labelled native select                                    |
| Badge               | Noninteractive status label                               |
| StatusMessage       | Informational, success, warning, or error message         |

Keep each component in its own file.

Components accept content through props. Do not put hospital-specific
procedures or prices inside generic UI components.

## Page structure

PageShell creates one main landmark with the shared main-content ID.

Use one PageShell per page. Do not nest PageShell or main elements.

Available content widths:

- reading: focused instructions and short content
- wide: directories and layouts that need more horizontal space

The skip link is the first keyboard-focusable element. Activating it
focuses the main landmark.

The brand link returns to the application root.

## Forms

Input requires a visible label and an identifier.

Optional hint and error text receive identifiers linked through
aria-describedby. Existing external description identifiers are
preserved.

An error marks the input as invalid. Removing the error removes its
generated error association.

Use Input for the supported text-like input types. It is not a checkbox,
radio, file-upload, or hidden-input component.

Select uses the browser's native selection behavior.

Keep instructions visible. A placeholder is not a replacement for a label.

## Status messages

StatusMessage accepts title, description, tone, optional action, and
heading level.

Live-region behavior must be chosen deliberately:

- off: static information
- polite: changing status that can wait for an announcement
- assertive: an urgent error requiring immediate attention

Select the heading level to match the surrounding page hierarchy.

Do not rely on color alone to communicate status. Use descriptive text.

## Accessibility and motion

Interactive controls have a minimum height of 48 CSS pixels.

Informational badges are not interactive tap targets.

The interface provides visible keyboard focus outlines.

Reduced-motion preferences shorten transitions and animations. The
current UI uses brief color transitions and no animation library.

Long text can wrap instead of forcing horizontal overflow.

Check both languages and both themes at 320px and 375px viewport widths.
Also check desktop layouts and 200% browser zoom.

## Selected contrast measurements

These values were calculated from the configured opaque sRGB colors.

| Pair                                 | Light   | Dark    |
| ------------------------------------ | ------- | ------- |
| Main text against page background    | 13.61:1 | 15.89:1 |
| Muted text against page background   | 5.75:1  | 9.71:1  |
| Select border against select surface | 6.13:1  | 8.66:1  |

These measurements cover the listed pairs only. They are not a complete
WCAG conformance assessment.

## Verification

Run from the project root:

    npm.cmd run format
    npm.cmd run check
    npm.cmd audit

Current automated baseline:

    181 tests across 22 test files

UI tests cover language and theme interaction, saved preferences,
blocked storage, cross-tab changes, form accessibility relationships,
status messages, and keyboard skip navigation.

Browser checks are still necessary for visual appearance, font loading,
focus visibility, wrapping, and zoom behavior.

Input, Badge, and StatusMessage are available for upcoming screens.
Their appearance in those screens must be checked during integration.

Full screen-reader, real-device, slow-network, and application-wide
accessibility verification remain part of final QA.
