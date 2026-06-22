# Sprint 21: Attachment Reassignment

## Goal

Close the deleted-task attachment repair gap by keeping stale task-linked attachments visible in the shell and allowing them to be reassigned to a live task or back to project level without introducing a special-case data path.

## Delivered

- Added a shared `AttachmentUpdateRequest` contract across TypeScript, Tauri commands, and Rust backend services.
- Added backend attachment metadata updates that:
  - keep the attachment inside its original project
  - accept either `task_id = null` or a live task in the same project
  - append a normal `attachments` `update` entry to `change_log`
- Fixed `fetch_attachment` so it applies the same deleted-task join rule as `list_attachments`, preventing stale task titles from reappearing during repair flows.
- Added frontend attachment-scope helpers plus tests to keep reassignment selections stable only for stale deleted-task links.
- Updated the attachments panel to:
  - label deleted-task links explicitly
  - show a reassignment selector only for stale task-linked attachments
  - save the reassignment through the existing backend-owned attachment boundary
- Updated README, architecture docs, and `LEARNINGS.md` so contributors can see that deleted-task attachment repair is now part of the shipped shell behavior.

## Validation

- Passed: `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml` with 22 tests
- Passed: `git diff --check`
- Mainline verification passed for the already-merged prior sprint:
  - GitHub Actions run `27950960744` on `main` finished green for `Frontend`, `Rust`, and `Tauri Smoke`

## Validation Notes

- Blocked in this Codex desktop environment:
  - `CARGO_TARGET_DIR=/tmp/900project-cargo-check ./scripts/verify-local.sh`
  - `./node_modules/.bin/vite build`
  - `./node_modules/.bin/vitest run src/lib/attachments.test.ts src/lib/i18n.test.ts`
- Each blocked frontend command stayed attached with no diagnostics until manual interruption, matching the repo's earlier local Node no-output pattern.
- No frontend validation processes were left running afterward.

## Follow-on Work

- Inline attachment preview is still out of scope; deleted-task reassignment continues to rely on metadata repair plus OS-owned file opening.
- Import-review UX still needs incoming-side inspection for attachments when the local record has already been deleted or when the reviewer needs to compare binary payloads directly.
- Release-signing automation remains the next likely repo-level polish slice once the attachment repair gap is closed.
