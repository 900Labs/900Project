# Sprint 73: UI Release Polish

Sprint 73 is a bounded public-release polish slice for the app shell after the Sprint 72 public release foundations. The goal is to make the v0.1.0 interface feel more stable and production-ready without changing backend behavior, storage contracts, import/export semantics, or broad workflows.

## Goals

- keep the existing dense operational project-management surface rather than turning the shell into a landing page
- reduce oversized rounding on operational cards, controls, rows, and panels
- improve button, input, disabled, hover, and focus ergonomics with consistent touch targets
- contain narrow-width layout pressure in local scroll regions for boards, timelines, calendars, previews, and conflict-review surfaces
- improve responsive behavior for sidebar/content, workspace panels, toolbars, path pickers, Kanban, Gantt, calendar, and dense action rows
- update release-facing sprint documentation and local validation notes

## Changes

- Reworked the shared CSS primitives in `src/app.css` around 8px operational radii, consistent button/input heights, clearer disabled states, stronger text wrapping, and contained scrollbars.
- Removed the decorative radial background and kept the shell on a restrained operational palette with existing teal, amber, and red state accents.
- Tightened responsive breakpoints so the shell and RTL shell reset to a single column, path pickers stack at compact widths, and action rows wrap without clipping long labels.
- Made Kanban, Gantt, calendar, attachment preview, import-conflict, metric, and report surfaces keep their own scroll or wrapping behavior instead of forcing page-level overflow.
- Updated the hero chrome from stale sprint-oriented copy to v0.1.0 release-facing workspace copy in `src/App.svelte`.
- Replaced visible stale sprint-era shell copy with durable release-facing product language in the locale pack.
- Added a small API invoke wrapper so a plain browser/dev-server load reports the missing Tauri desktop runtime clearly across browser error shapes instead of surfacing the raw `undefined.invoke` exception.

## Validation

- Passed: `npm run check`
- Passed: `npm test -- --run`
- Passed: `npm run build`
- Passed: `git diff --check`
- Passed: browser desktop check at 1440px wide with no page-level horizontal overflow, no visible stale sprint copy, and a friendly non-Tauri runtime message.
- Passed: browser mobile check at 390px wide with no page-level horizontal overflow, no clipped buttons, no visible stale sprint copy, and a friendly non-Tauri runtime message.

## Notes

- This sprint intentionally does not change backend commands, database schema, release scripts, import/export logic, task ordering, timer behavior, or attachment capabilities.
- The new focused API test covers browser/dev-server runtime messaging variants and preserves unrelated command failures; existing component and helper coverage remains the behavior guard for project workflows.
