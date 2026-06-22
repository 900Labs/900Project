# Sprint 18: In-App Import Conflict Resolution

## Goal

Turn bundle-import conflicts from a review-only report into an actionable in-app workflow while preserving the existing no-partial-write import contract.

## Delivered

- Extended bundle import requests to accept optional per-record conflict resolutions:
  - `keep_local`
  - `use_incoming`
- Kept the first import pass unchanged as a conflict-analysis pass that commits nothing when divergent history is detected.
- Added backend resolution application that:
  - validates the submitted resolutions against the current conflict set and its reviewed version/change-log fingerprint
  - applies every chosen outcome in one transaction
  - writes a local `change_log` update entry with resolution metadata instead of replaying a conflicting foreign branch verbatim
- Conflict rows now expose each side's latest operation so delete-vs-edit decisions show whether the local or incoming side is the delete.
- Added repeat-import suppression for the exact same already-resolved bundle state by recording the resolved incoming change ID in the local resolution metadata.
- Tightened attachment blob restoration so import writes blobs only for the final live attachment rows after merge decisions and resolutions, avoiding new orphan blobs for skipped incoming records.
- Added Svelte-shell conflict actions with:
  - per-record keep-local and use-incoming buttons
  - per-group bulk selection buttons
  - resolution progress reporting
  - a retry action that resubmits the same bundle path with explicit selections
- Expanded localized transfer copy across all shipped locales for the new resolution actions and guidance.
- Updated README, architecture docs, and `LEARNINGS.md` for the new merge behavior.

## Validation

- `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`

## Validation Notes

- Local Rust validation is green, including new regression tests for:
  - resolving edit conflicts by using incoming
  - resolving edit conflicts by keeping local
  - reimporting the same resolved bundle without resurfacing the same conflict
  - rejecting stale or wrong-bundle resolution fingerprints before writes
  - surfacing delete-vs-edit local/incoming operation direction
- Frontend verification still depends on the repo's flaky local Node tooling in this Codex desktop environment. Re-run `./scripts/verify-local.sh` or the direct `node_modules/.bin` checks in a normal terminal if the local sandboxed Node process stalls again without diagnostics.

## Follow-on Work

- Add richer conflict-detail UX:
  - field-level diffs
  - side-by-side before/after values
  - jump-to-record actions per entity type
- Decide whether future cross-device sync needs a stronger post-resolution lineage model than the current local resolution metadata.
