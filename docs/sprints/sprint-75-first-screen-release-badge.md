# Sprint 75: First-Screen Release Badge

Sprint 75 is a narrow pre-tag polish slice for the first public `v0.1.0` release. It closes the consistency gap found after Sprint 73 and Sprint 74: the open-workspace chrome already showed the release identity, but the create/open workspace first screen did not expose `v0.1.0` prominently enough before a workspace was opened.

## Goals

- show `v0.1.0` on the initial create/open workspace shell before any workspace is open
- keep the first screen operational and dense, not a marketing landing page
- avoid backend, storage, Tauri, release-script, workspace-behavior, or broader UI scope changes
- add focused App-level coverage proving the initial shell exposes the release identity
- record the sprint in the release-readiness docs before v0.1.0 tagging

## Changes

- Added a compact `v0.1.0` release badge to the sidebar brand row so it is visible with the create/open workspace controls on the first screen.
- Kept the existing open-workspace hero version label intact for the status shell after a workspace is opened.
- Added an App component test that renders the closed-workspace initial shell, asserts the sidebar release badge text and accessible label, and confirms the closed state does not load workspace overview data.
- Updated README status/index entries, local validation closeout notes, and `LEARNINGS.md` for the Sprint 75 consistency fix.

## Validation

- Passed: `./node_modules/.bin/vitest run src/App.test.ts`
- Passed: `npm run check`
- Passed: `npm run build`
- Passed: `git diff --check`

## Notes

- This sprint intentionally does not change workspace creation/opening behavior, project data loading, storage contracts, release automation, or Tauri capabilities.
- The badge is deliberately small and tied to the app brand chrome so the first screen remains the operational create/open workflow.
