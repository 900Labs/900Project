# MVP Hardening and Release Foundations

Sprint 7 adds the first hardening layer on top of the offline planning core.

## Scope

- Workspace lock state is enforced in Rust `AppState`, not just hidden in the frontend.
- Default desktop capabilities are reduced to `core:default`; unused filesystem and store plugins are removed from the shell.
- The frontend now reads and writes a real `locale` setting and uses it for the shell copy and Gantt headers.
- CI gains concurrency cancellation, and Sprint 14 later narrows the trigger model so sprint work validates once on the PR to `main` and once more after merge on `main`.
- A manual release workflow now builds desktop bundles on Linux, Windows, and macOS and uploads them as artifacts.

## Workspace Lock Model

- Lock configuration remains local-only and lives in `app_settings`.
- Keys:
  - `app_lock.enabled`
  - `app_lock.pin_hash`
- When a workspace is opened, the backend loads lock configuration and marks the shell as locked before any project/task commands can run.
- While locked, normal workspace commands fail with `workspace is locked`.
- Allowed while locked:
  - `workspace_status`
  - `app_lock_status`
  - `app_lock_unlock`

## Release Foundations

- `release.yml` is intentionally manual for now.
- It builds signed-ready desktop bundles once release signing material and platform notarization credentials are supplied.
- The workflow currently uploads artifacts instead of publishing releases automatically because the repo still needs production signing secrets and the dual Windows installer split is not fully automated yet.

## Follow-on Notes

- The offline WebView2-bundled Windows installer still needs a dedicated release job path.
- Signed updater publication still needs secret-backed release credentials and client-side updater integration.
- Sprint 15 refreshed the shared GitHub Actions dependencies onto current Node 24-based majors. Keep those action versions current whenever GitHub announces a runner-runtime deprecation cycle.
- Sprint 16 added a maintainer-side merge guard because this repository's hosting plan does not enforce protected-branch checks on `main`. Workflow discipline has to be encoded in tooling, not just assumed from GitHub settings.
- Sprint 11 later expanded the locale layer to Spanish, Arabic, Swahili, and Hindi, plus RTL document direction for Arabic. Some long-tail shell copy still falls back to English and should keep moving into the shared catalog instead of growing new hard-coded strings.
