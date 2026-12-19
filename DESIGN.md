---
name: "BITM Contineo Academic Dossier"
description: "A crisp, light-first academic design system for Ballari Institute of Technology & Management's Contineo Attendance Tracker, pairing deep crimson institutional authority with calm teal eligibility indicators."
---

## Overview

BITM Contineo Academic Dossier is built for students and faculty at Ballari Institute of Technology & Management (BITM) to check course-wise attendance and 85% eligibility status without friction. The visual style blends **Minimalism** and **Corporate / Modern** clarity: generous pure-paper whitespace, crisp typographic hierarchy, and restrained color used only to communicate institutional identity and attendance standing.

The interface avoids heavy dark overlays, neon glows, and cluttered dashboard widgets. Every screen prioritizes a single primary action or insight—entering a University Seat Number (USN) on the welcome screen, or scanning overall 85% eligibility and per-course margins on the student dashboard.

## Colors

The palette pairs a deep institutional **Crimson** primary (`#760009` / `#991B1B`) with a calm **Teal** secondary (`#006A63`) for 85%+ eligible status, over pure white (`#FFFFFF`) cards and warm paper (`#FFF8F7`) page grounds. Semantic status tokens (`success`, `warning`, `error`) are reserved strictly for attendance eligibility thresholds (≥ 85% Eligible, 75%–84% Borderline, < 75% Shortage).

```yaml
colors:
  success: "#006A63"
  on-success: "#FFFFFF"
  success-container: "#E0F5F2"
  on-success-container: "#003733"
  warning: "#8A4B00"
  on-warning: "#FFFFFF"
  warning-container: "#FEF0D6"
  on-warning-container: "#4A2600"
  light:
    primary: "#760009"
    on-primary: "#FFFFFF"
    primary-container: "#991B1B"
    on-primary-container: "#FFFFFF"
    secondary: "#006A63"
    on-secondary: "#FFFFFF"
    secondary-container: "#99EFE5"
    on-secondary-container: "#003733"
    tertiary: "#003A5C"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#E7F2FF"
    on-tertiary-container: "#001D32"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FFF8F7"
    on-background: "#261817"
    surface: "#FFF8F7"
    surface-dim: "#EED4D1"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FFF0EF"
    surface-container: "#FFE9E6"
    surface-container-high: "#FCE2DF"
    surface-container-highest: "#F6DDDA"
    on-surface: "#261817"
    on-surface-variant: "#59413E"
    outline: "#8D706D"
    outline-variant: "#E1BFBB"
    inverse-surface: "#3C2D2B"
    inverse-on-surface: "#FFEDEA"
  dark:
    primary: "#FFB4AC"
    on-primary: "#690007"
    primary-container: "#991B1B"
    on-primary-container: "#FFEDEA"
    secondary: "#80D5CB"
    on-secondary: "#003733"
    secondary-container: "#00504A"
    on-secondary-container: "#9CF2E8"
    tertiary: "#94CCFF"
    on-tertiary: "#003352"
    tertiary-container: "#004B74"
    on-tertiary-container: "#CDE5FF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#1D100F"
    on-background: "#F6DDDA"
    surface: "#1D100F"
    surface-dim: "#170B0A"
    surface-bright: "#453534"
    surface-container-lowest: "#170B0A"
    surface-container-low: "#261817"
    surface-container: "#2A1C1B"
    surface-container-high: "#352625"
    surface-container-highest: "#41312F"
    on-surface: "#F6DDDA"
    on-surface-variant: "#E1BFBB"
    outline: "#A88A86"
    outline-variant: "#59413E"
    inverse-surface: "#F6DDDA"
    inverse-on-surface: "#3C2D2B"
```

## Typography

A three-role Google Fonts pairing from our technical-modern selection: **Outfit** for geometric, confident headings and attendance percentages; **Instrument Sans** for clean, legible body copy and course titles; and **Spline Sans Mono** for University Seat Numbers (`3BR23CS001`), course codes (`BCS501`), and tabular class counts.

```yaml
typography:
  display-lg:
    fontFamily: "Outfit"
    fontSize: 44px
    fontWeight: 700
    lineHeight: 50px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Outfit"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.35px
  headline-lg:
    fontFamily: "Outfit"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Outfit"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Outfit"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.25px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.25px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.25px
```

## Layout & Spacing

Desktop uses a **Fixed-Max-Width Grid** (`max-w-5xl`, `1024px`) for the dashboard and a focused `max-w-lg` (`512px`) container for the USN lookup hero, leaving generous editorial margins. Mobile (`390px`) uses a **Fluid Grid** with `16px` page margins and single-column stacking. All spacing follows an `8px` base rhythm (`4px` half-step for micro-alignments).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Depth is conveyed through **Tonal Layers** and **Soft Ambient Shadows** rather than heavy borders or dark-mode blurs. The page canvas sits on `surface` (`#FFF8F7`), while primary interactive cards and tables sit on `surface-container-lowest` (`#FFFFFF`) with a subtle `1px` `outline-variant` hairline and a diffused low-opacity shadow (`0 8px 30px rgba(38, 24, 23, 0.05)`).

## Shapes

The system uses a **Soft Modern** shape language: generous `16px` corners on primary cards and containers, `10px` (`DEFAULT`) on inputs and buttons for approachable precision, and `9999px` (`full`) on status pills and quick-select USN chips.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and purposeful. Button hovers, input focus rings, and filter chip toggles respond within `120ms`. Progress bars and course card reveals ease in over `240ms` with a decelerating curve. No decorative loops or layout-shifting transitions.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Clear, encouraging, and academic. Avoids technical jargon ("API health", "SIMS simulator" stays subtle in the footer) in favor of student-first clarity ("85% Eligibility Status", "Classes attended", "Safe to miss 2 classes").
- **Capitalisation:** Sentence case for headings, labels, and buttons ("View my attendance", "Faculty login", "Enter your USN"). All-caps only for official acronyms (`BITM`, `USN`, `SIMS`).
- **Numbers:** Always use `tabular-nums` for percentages (`88.2%`), class ratios (`30 / 34`), and USN codes (`3BR23CS001`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
