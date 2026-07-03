# MVP Hardening and Release Foundations

Sprint 7 adds the first hardening layer on top of the offline planning core.

## Scope

- Workspace lock state is enforced in Rust `AppState`, not just hidden in the frontend.
- Default desktop capabilities remain intentionally narrow at `core:default` plus `dialog:default`; generic filesystem, shell, process, opener, CLI, and store plugins remain out of the shell.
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
- Sprint 24 then adds the in-app updater client through a Rust-owned command surface:
  - signed updater-capable builds can expose status, check, install, and restart actions in the shell
  - unsigned/dev builds and the offline Windows installer surface explicit disabled-state reasons instead of failing at click time
- Sprint 25 adds optional macOS release signing and notarization plumbing:
  - the manual release workflow now has a dedicated `notarize_macos` toggle
  - Apple signing and notarization inputs are scoped to the notarized macOS build step instead of every release matrix child
  - the release helper normalizes Apple ID or App Store Connect API-key auth into the exact Tauri environment contract
  - App Store Connect `.p8` key content can be stored as a repo secret, takes precedence over a configured path, and is materialized to a reviewed temporary file only for the macOS build process
- Sprint 26 adds publish-asset verification:
  - the publish job now validates staged asset checksums, variant coverage, `release-index.json`, and `latest.json` before upload
  - maintainers also get a repo-owned `release:verify:publish` command instead of relying only on checklist prose
- Sprint 41 adds release evidence and rollback drill artifacts:
  - `release-publish/release-evidence-ledger.json` is now generated from the same staged manifests and verified publish directory that the release upload uses
  - the ledger points at the release process, rollback drill, staged manifests, published assets, and supporting transfer-fixture evidence instead of relying on maintainer memory
  - release recovery documentation now treats the ledger as a first-class artifact alongside `release-index.json` and optional `latest.json`
- Sprint 47 adds a repo-owned release boundary regression pack:
  - maintainers can rerun one command to verify capability scope, updater build gating, workflow secret scoping, child-build env scoping, and the continued absence of generic Tauri plugin escape surfaces
  - the command proves the current capability baseline from capability JSON, `tauri.conf.json`, runtime plugin init, and dependency surface together instead of treating any one file as the whole contract
  - the command emits one machine-readable JSON report on both success and failure, so Sprint 47 leaves behind repeatable evidence instead of a prose-only trust review
- Sprint 50 adds a repo-owned release witness pack:
  - maintainers can turn `release-evidence-ledger.json`, staged manifests, publish inventory, updater provenance, the boundary report, and optional supplied GitHub release state into one auditable folder
  - the witness contract stays public-safe and machine-readable instead of relying on workflow-log archaeology or maintainer oral history
  - optional external release state is copied only from a reviewed JSON snapshot, not fetched live during witness generation

## Sprint 44 Supportability Boundary

- Support-bundle export is backend-owned and writes one reviewed JSON artifact to the chosen output path.
- The bundle is intentionally diagnostic, not portable state:
  - it includes app version, updater state, workspace summary counts, lock-state summary, and repo-evidence pointers
  - it excludes workspace rows, attachment content, passphrases, PIN hashes, and generic environment secrets
- Settings export is whitelist-based. `locale` is currently the only included setting key; all other keys are surfaced only as `redacted_keys`.
- Repo evidence is summarized as relative-path pointers, size/checksum metadata, and compact facts rather than by copying the full release, fixture, or performance artifacts into the support bundle.
- Missing or unparseable repo evidence becomes explicit warning diagnostics in the bundle instead of a silent omission or raw file dump.

## Follow-on Notes

- The updater client now depends on build-time public-key and endpoint configuration. Local dev builds or release variants that intentionally omit that config must keep surfacing a reviewed disabled state rather than pretending the updater is available.
- The repo now represents the macOS signing/notarization credential contract in the release workflow, but the first maintainer-run notarized release still needs real Apple credentials and artifact verification outside CI.
- Release evidence is now machine-readable, but it is only as trustworthy as the staged `release-downloads/` tree and the verified `release-publish/` directory it points to. Do not patch the flattened publish directory by hand and pretend the ledger is still authoritative.
- Release witness generation should stay downstream of the verified ledger and publish directory. Do not point witness output into `release-publish/` or add live network fetches just to make the witness look more complete.
- Sprint 15 refreshed the shared GitHub Actions dependencies onto current Node 24-based majors. Keep those action versions current whenever GitHub announces a runner-runtime deprecation cycle.
- Sprint 16 added a maintainer-side merge guard because this repository's hosting plan does not enforce protected-branch checks on `main`. Workflow discipline has to be encoded in tooling, not just assumed from GitHub settings.
- Sprint 11 later expanded the locale layer to Spanish, Arabic, Swahili, and Hindi, plus RTL document direction for Arabic. Some long-tail shell copy still falls back to English and should keep moving into the shared catalog instead of growing new hard-coded strings.
