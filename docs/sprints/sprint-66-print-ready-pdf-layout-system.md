# Sprint 66: Print-Ready PDF Layout System

Sprint 66 closes the committed post-polish additional-scope lane by upgrading the original summary-only Rust PDF export into a print-ready project pack. The goal is to keep rendering Rust-owned and deterministic while widening the output from one text-heavy report page into a maintained offline document system for report, list, board, and timeline surfaces.

## Scope

- keep `Sprint 66` as the active continuation slice across the roadmap, maintainer, and drift-check surfaces
- upgrade `export_project_pdf` into a full project PDF pack while keeping `report_project_pdf_export` as the narrower report-only path on the same engine
- derive printed list, board, and timeline content from the existing local task, dependency, milestone, and report contracts instead of inventing a print-only payload
- add shared print-theme and pagination rules inside a dedicated Rust PDF module
- update the export-panel copy, maintainer validation guidance, architecture docs, sprint note, and `LEARNINGS.md`

## Artifacts

- `src-tauri/src/pdf.rs`
- `src-tauri/src/db/mod.rs`
- `src-tauri/src/lib.rs`
- `src/App.svelte`
- `src/lib/i18n.ts`
- `docs/architecture/print-ready-pdf-layouts.md`
- `docs/architecture/time-tracking-dashboard-and-export.md`
- `docs/architecture/reporting-and-calendar.md`
- `README.md`
- `docs/maintainers/handoff-pack.md`
- `docs/maintainers/ops-kit.md`
- `docs/process/local-validation.md`
- `docs/roadmaps/post-v1.1-polish.md`
- `docs/roadmaps/post-v1.1-execution-plan.md`
- `docs/roadmaps/post-v1.1-implementation-map.md`
- `docs/roadmaps/post-v1.1-additional-scope-plan.md`
- `scripts/maintainers/evidence-freshness.js`
- `scripts/maintainers/evidence-freshness.test.js`
- `LEARNINGS.md`

## Validation

Focused validation for this sprint should include:

- `cargo fmt --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/var/folders/tx/vv_6yygx00j3t0__17dxt9c00000gn/T/900project-verify-65b cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`
- `npm run check`
- `git diff --check`

Validation caveat:

- on a nearly full disk, reuse a previously successful Rust target cache instead of creating a fresh verifier target under `/var/folders/.../T` for every rerun

GitHub Actions note:

- PR `#65` run `28675889900` failed before runner start because GitHub reported account billing/spending-limit problems, not because of a repo regression.
- Blocked jobs: `Rust` job `85049091638`, `Frontend` job `85049091651`; `Tauri Smoke` job `85049098902` stayed skipped.

## Contract To Preserve

This sprint stays narrow:

- it keeps PDF rendering offline and Rust-owned
- it does not reintroduce WebView printing, screenshots, or network-required export
- it does not persist a second print-only task, board, timeline, or report model

## Contract Delivered

- `export_project_pdf` now renders a multi-page project PDF pack with cover, report, task-list, board, and timeline pages.
- `report_project_pdf_export` stays supported as a narrower report-only PDF path on the same backend engine.
- Print pagination and theme tokens now live in a dedicated Rust PDF module instead of inside the database module.
- The shell now presents the export as a project PDF pack rather than as a report-only PDF.
- Timeline export now stays aligned with the live Gantt scheduling contract: due-date-only tasks still render as scheduled work, and milestone-only projects still emit timeline pages.
- The backend renderer now normalizes emitted PDF text to an ASCII-safe fallback so the base-font export path stays valid until an embedded multilingual font pack exists.

## Ordered Carry-Forward

- Remaining ordered continuation after Sprint 66: none.
- Sprint 66 closes the committed post-polish additional-scope lane.
