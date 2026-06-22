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
- Sprint 22 extends it into an explicit release-ops workflow:
  - Linux, macOS, Windows online, and Windows offline installers build as separate variants.
  - The offline Windows installer uses Tauri's `offlineInstaller` WebView2 mode and is renamed with an `-offline-webview2` suffix before publication.
  - Optional signed updater artifacts are generated only for Linux, macOS, and Windows online builds, and the publish job can emit a static `latest.json` updater manifest plus a draft GitHub release.
- macOS notarization credentials and the in-app updater client remain follow-on work.

## Follow-on Notes

- Updater client integration still needs the Tauri updater plugin, public-key configuration, and endpoint wiring in the app runtime before end users can consume the published `latest.json`.
- macOS signing and notarization credentials are still not represented in workflow secrets, so the current release automation stops at unsigned build artifacts and draft-release publication.
- Sprint 15 refreshed the shared GitHub Actions dependencies onto current Node 24-based majors. Keep those action versions current whenever GitHub announces a runner-runtime deprecation cycle.
- Sprint 16 added a maintainer-side merge guard because this repository's hosting plan does not enforce protected-branch checks on `main`. Workflow discipline has to be encoded in tooling, not just assumed from GitHub settings.
- Sprint 11 later expanded the locale layer to Spanish, Arabic, Swahili, and Hindi, plus RTL document direction for Arabic. Some long-tail shell copy still falls back to English and should keep moving into the shared catalog instead of growing new hard-coded strings.
