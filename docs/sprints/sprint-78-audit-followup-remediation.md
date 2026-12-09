# Sprint 78 — Audit Follow-Up Remediation

## Goal

Close the highest-severity findings from the August 2026 follow-up review: workspace-open safety, deletion and audit agreement, timer truth, user-facing error rendering, Gantt date fidelity, release-path layout correctness, witness gating, and CI supply-chain pinning.

## Delivered

- Made every workspace migration transactional: schema DDL and the `user_version` bump now commit atomically, so a crash mid-migration can no longer strand a workspace between applied schema and stale version.
- Replaced the recurrence catch-up error with cap-and-skip behavior: stale rules materialize at most the 512 most recent occurrences and persist an advanced `next_run_date`, so a shelved offline device can always reopen its workspace.
- Aligned deletion semantics with the integrity audit: deleting a project or task now cascades soft-deletes through dependent live tasks, subtasks, dependencies, attachments, and time entries, emits change-log tombstones, prunes orphaned blobs, and leaves `workspace_integrity_audit` healthy.
- Recorded the true `started_at` on `stop_timer` across pause and resume, replacing the back-computed start that distorted day bucketing in reports.
- Replaced frontend `String(cause)` error formatting with a shared `formatErrorCause` helper that renders the backend `ErrorPayload` message instead of `[object Object]`.
- Preserved day-of-month in month-zoom Gantt drags with end-of-month clamping, ending silent date rewrites to the first of the month.
- Made release-evidence ledger manifest resolution layout-agnostic across the local flat layout and the real CI `900project-<variant>-<tag>` artifact layout, including CI-layout fixtures and end-to-end publish-directory coverage.
- Added `--strict` to the release witness pack (warning status now exits non-zero) and wired it into the publish-release job; fixed bare boolean flag parsing in the shared CLI option reader.
- Pinned all 21 workflow `uses:` refs to commit SHAs, aligned `upload-artifact` to v7 across workflows, and added least-privilege `permissions: contents: read` to CI.

## Maintained Limits

- Recurrence catch-up cap is unchanged at 512 generated tasks per materialization pass; only the failure mode changed from error to cap-and-skip.
- Delete cascades emit the same soft-delete tombstones and change-log entries as single-row deletes; no hard deletes were introduced.
- The witness pack keeps exit code 0 on warnings without `--strict` so local flows that legitimately warn are unaffected.

## Validation

- 112 Rust library tests, 223 Node tooling tests, 129 Vitest frontend tests, svelte-check clean, `cargo check` warning-free, and a production Vite build.
- Each fix landed with targeted tests: migration rollback recovery, catch-up cap and reopen stability, cascade-plus-audit-healthy for projects and task subtrees, pause/resume timer truth, error-cause formatting, month-shift clamping, both ledger layouts, and the strict exit-code matrix.
- Note: this workstation currently hangs on Vitest and ESLint startup (reproduced on a clean `main` checkout); the Vitest count above is from the verified frontend run and no vitest-covered source changed after it. CI owns both gates.

## Release Caveats

- The `dtolnay/rust-toolchain` SHA pins the setup action. It installs the current stable compiler, and the Rust CI job explicitly requests `rustfmt`.
- The witness pack output directory is not yet uploaded as a workflow artifact; a strict failure leaves the evidence pack ephemeral on the runner.
