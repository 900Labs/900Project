# Sprint 45: Workspace Integrity Audit and Repair Drill

## Goal

Turn the existing backend integrity rules into a maintainer-facing workspace-health report, while keeping repair explicitly narrower than audit visibility.

## Delivered

- Added a Rust-owned workspace-integrity audit report with grouped findings, evidence rows, and blocking-versus-repairable classification.
- Audited the current workspace for:
  - task/project and task/parent drift
  - task hierarchy cycles
  - dependency reference drift and dependency cycles
  - attachment row drift plus missing or checksum-mismatched live blobs
  - orphaned attachment blobs
  - time-entry drift
  - timer/task mismatches
- Added one explicit deterministic repair action:
  - prune orphaned attachment blobs
- Added a maintainer-facing transfer-panel surface that can run the audit, show the grouped findings, and rerun after orphan-blob pruning.
- Added a dedicated integrity-audit process doc and refreshed the roadmap, maintainer handoff, validation, and learnings docs for the new active sprint.

## Validation

- `./scripts/verify-local.sh`
- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/private/tmp/900project-sprint45-cargo cargo test --manifest-path src-tauri/Cargo.toml audits_ -- --nocapture`
- `npm exec -- svelte-check --tsconfig ./tsconfig.json`
- `git diff --check`

## Validation Notes

- The focused automated coverage for this sprint is Rust-side because the key contract is the integrity finding taxonomy plus the deterministic orphan-blob repair path.
- `./scripts/verify-local.sh` passed end to end, including Vitest, release helper tests, production build, Rust checks, and the full Rust test suite.
- `npm exec -- svelte-check --tsconfig ./tsconfig.json` passed with the existing five self-closing `iframe` warnings in `src/App.svelte`. Sprint 45 does not change that baseline.
- Sprint 45 does not yet add a dedicated frontend test for the audit panel. The shell surface currently relies on typecheck/build coverage plus the backend-owned report tests.
- PR #44 GitHub Actions run `28636576573` failed before any steps started. Check-run annotations on `Frontend` (`84924119839`) and `Rust` (`84924119826`) report the same external GitHub billing or spending-limit blocker already seen in Sprint 44, so this sprint relies on local validation evidence until repository billing is restored.

## Next Boundary

- Sprint 46: Schema Evolution and Compatibility Matrix
- Sprint 45 intentionally keeps broad task, dependency, timer, and live-row corruption report-only. Future sprints can add more explicit repair paths only where the outcome is deterministic and auditable.
