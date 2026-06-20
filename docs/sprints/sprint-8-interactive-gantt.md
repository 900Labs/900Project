# Sprint 8: Interactive Gantt

## Goal

Turn the Sprint 4 read-only timeline into an editable scheduling surface with dependency authoring, critical-path highlighting, and zoom-to-fit behavior.

## Delivered

- Added backend dependency CRUD commands and validation for `task_dependencies`.
- Added frontend dependency types and dependency list/delete flows.
- Extended the Gantt helper to render dependency lines and compute a visible critical path.
- Added drag-to-move and drag-to-resize interactions that persist date changes through `task_update`.
- Added zoom-to-fit selection and first-class `start_date` entry during task creation.
- Added an explicit shared `svelte.config.js` plus committed `pnpm-lock.yaml` to stabilize frontend validation across local and CI environments.
- Pinned the Tauri JS packages to the same `2.10` minor line as the Rust crate resolved in `Cargo.lock` so the smoke build no longer fails on package-version mismatch.
- Updated the architecture and sprint documentation for the new scheduling layer.

## Validation

- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s8 cargo check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s8-test cargo test --manifest-path src-tauri/Cargo.toml`
- Attempted `npm run test` under Node `v22.22.3`; it printed the `vitest run` banner and then remained open with no test output.
- Attempted `npm run check` under Node `v22.22.3`; it printed the `svelte-check --tsconfig ./tsconfig.json` banner and then remained open with no diagnostics.
- Attempted `/opt/homebrew/opt/node@20/bin/npm run check` under Node `v20.20.1`; it showed the same banner-only stall, so the local issue is not specific to Node 22.
- Attempted targeted frontend validation with `/opt/homebrew/opt/node@20/bin/npx eslint src/App.svelte src/app.css src/lib/api.ts src/lib/gantt.ts src/lib/gantt.test.ts src/lib/types.ts` and `/opt/homebrew/opt/node@20/bin/npx vitest run src/lib/gantt.test.ts`; both also stalled without diagnostics in this Codex desktop environment.
- Frontend CI remains the authoritative verification path for this sprint when the local desktop runner repeats the known Node-tooling stall pattern.

## Notes

- The current interactive slice preserves the existing task model instead of introducing a separate scheduling table.
- Dependency rendering and critical-path highlighting operate on scheduled visible tasks only.
- This sprint prioritizes deterministic offline persistence over high-fidelity gesture tooling; direct line drawing and richer dependency visuals remain future follow-on work.
