# Release Process

`CI` validates pull requests and merged changes. Maintainers start `Release` manually. It builds desktop packages, tests the installed Windows and Linux apps, and can prepare a GitHub draft.

## CI

- Workflow: `.github/workflows/ci.yml`
- Runs on pull requests targeting `main` and on post-merge pushes to `main`.
- Avoids duplicate sprint-branch `push` plus `pull_request` runs by not validating raw `codex/sprint-*` pushes directly.
- Uses `github.head_ref || github.ref_name` in the workflow-level concurrency key so PR and branch naming stay aligned when cancellation does apply.
- Main requires the Rust, Frontend, Browser Shell E2E and Tauri Smoke checks from GitHub Actions.

## Manual Release Workflow

- Workflow: `.github/workflows/release.yml`
- Trigger: `workflow_dispatch`
- Required input:
  - `release_tag`
  - `release_scope` (defaults to `windows-linux`)
- Optional input:
  - `publish_release`
  - `sign_updater`
  - `notarize_macos`

Current behavior:

1. Selects the build matrix with `scripts/release/release-scope.js`. Both scopes build `linux` on `ubuntu-24.04` plus `windows-online` and `windows-offline` on `windows-2022`. Only `all` adds `macos` on `macos-15` and `macos-intel` on `macos-15-intel`.
2. Tests workspace upgrades, attachment encryption and recovery, backup completion, external copy cleanup, multilingual PDFs and deletion-conflict round trips before bundling on Linux, Windows online and each selected Mac architecture. Each build stages a per-variant `release-manifest.json` before upload.
3. Renames the offline Windows installer artifacts with an `-offline-webview2` suffix so they can coexist with the normal Windows installer in one release.
4. Uses the repo-owned Windows icon asset set, including `src-tauri/icons/icon.ico`, during Tauri bundle generation. The Windows resource step does not accept a PNG-only icon set.
5. When `sign_updater=true`, enables Tauri `createUpdaterArtifacts` for Linux, macOS, and Windows online builds only.
6. Manual builds skip loading the updater plugin when the updater is disabled. When `sign_updater=true`, the release helper also injects the updater runtime config into updater-capable builds:
   - `NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY` from the repo variable `TAURI_UPDATER_PUBLIC_KEY`
   - `NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS` from the environment if set, otherwise a derived `https://github.com/<owner>/<repo>/releases/latest/download/latest.json` URL from `GITHUB_REPOSITORY`
7. When `notarize_macos=true`, only the notarized macOS build step receives Apple signing and notarization inputs, and the macOS build additionally:
   - requires `APPLE_CERTIFICATE` plus `APPLE_CERTIFICATE_PASSWORD`
   - accepts either Apple ID auth (`APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`) or App Store Connect API-key auth (`APPLE_API_KEY`, `APPLE_API_ISSUER`, plus `APPLE_API_KEY_CONTENT` or `APPLE_API_KEY_PATH`)
   - materializes `APPLE_API_KEY_CONTENT` to a temporary `AuthKey_<key-id>.p8` file and passes the resulting `APPLE_API_KEY_PATH` only to the macOS Tauri build child process
   - prefers `APPLE_API_KEY_CONTENT` over `APPLE_API_KEY_PATH` when both are configured, so GitHub-hosted releases do not accidentally use a stale runner-local path
8. Runs [installer verification](#windows-and-linux-installer-verification) for every Windows and Linux package. All cases must pass before the draft job can run.
9. When `publish_release=true`, verifies that the draft targets the workflow commit, downloads the staged artifacts and then runs the repo-owned `scripts/release/release-publish-assets.js` flow to collect `release-index.json`, optionally rebuild `latest.json`, verify the published asset set, and create or update the draft GitHub release with the exact verified files.
10. The publish flow also writes `release-evidence-ledger.json`, which points back to the exact staged manifests, verified publish assets, rollback drill doc, and supporting transfer-fixture evidence used for the release rehearsal.
11. Sprint 47 adds a repo-owned boundary regression pack that checks capability scope, updater build gating, workflow script paths, workflow secret scoping, child-process env scoping, and the absence of generic Tauri plugin escape surfaces before a maintainer widens the release/tooling boundary by accident.
12. The publish job uploads the release witness pack as a workflow artifact. It contains the ledger, staged manifests, updater verification and release checks used for the draft.

## Workflow Inputs

- `release_tag` must match the checkout's package, Cargo and Tauri app versions. Select the reviewed branch or commit for the candidate.
- `release_scope` selects `windows-linux` or `all`. For v0.1.1 and v0.1.2 rehearsals, select `windows-linux` and leave both signing switches off. The workflow rejects `notarize_macos=true` for this scope before starting any builds.
- `publish_release`: when `true`, the workflow uploads assets to a draft GitHub release instead of leaving them only as workflow artifacts.
- `sign_updater`: when `true`, the build expects signing secrets and emits signed updater-compatible assets plus `latest.json` during draft-release publication.
  The manifest only covers the selected platforms. Check existing clients on the same update endpoint before changing the scope of a signed release.
- `notarize_macos`: when `true`, the macOS build expects Apple signing credentials and notarization auth. Other platform build steps do not receive the Apple env.

## Windows and Linux installer verification

[The installer workflow](../../.github/workflows/verify-installers.yml) runs after the builds in both release scopes, including when `publish_release=false`. It has read access, receives no signing secrets and downloads the staged variants from the same run. The job checks each candidate against the version, platform, installer type, size and SHA-256 in its manifest before installation. Use a stable three-part desktop version such as `v0.1.2` so package registrations can be compared with the running app.

Each case uses a separate hosted runner. Ubuntu 24.04 exercises the DEB and AppImage, a Fedora 43 container exercises the RPM, and Windows Server 2022 exercises EXE and MSI with and without bundled WebView2.

| Case | What it proves |
| --- | --- |
| Fresh install | The packaged desktop app opens a window and reports the expected version and updater state. |
| Replace v0.1.0 | The new package replaces the broken installation. The old app cannot launch, so the test creates data in the new app. |
| Migrate from v0.1.1 | The old app creates plain and encrypted workspaces. The new app converts previously readable attachments in the encrypted workspace. |
| Upgrade the latest stable version | For a newer candidate, the last public app creates the workspaces and the candidate opens them after an in-place upgrade. |

All cases exercise PINs, keys, attachment previews, integrity checks, backup byte counts and a relocated restore with the source offline. Each runner checks four synthetic multilingual PDFs for embedded fonts, text, cover spacing, table borders and task order across pages. It discards the workspaces and PDFs locally. The logs show the tested digests and results.

Starting with v0.1.4, each candidate also verifies plain and encrypted backups and restores them to fresh destinations through the recovery commands. Upgrade cases first test untouched backups created by the older installed app. The runner compares their contents before and after recovery, moves the backup out of reach, then opens the restored copy and checks its PIN, data and attachments.

A new version gets 28 cases and 112 PDF checks. A same-version rehearsal gets 21 cases and 84 PDFs because reinstalling the same version cannot prove an upgrade. PRs changing the installer verifier also run those 21 cases on the pinned public packages. A PR run checks the test scripts. Use `Release` with `publish_release=false` to test freshly built packages.

Windows checks compare the installed font license and credits with the source files. New EXE and MSI builds use `licenses/Noto-OFL.txt` and `licenses/Noto-credits.md` as configured in `src-tauri/tauri.conf.json`. Only the pinned public v0.1.2 MSI replay expects the earlier filenames `licenses/OFL.txt` and `licenses/README.md`.

After publishing a new stable version, add its seven verified installer names and SHA-256 values to [baselines.json](../../scripts/installer-check/baselines.json) with the release's `signUpdater` setting. Compare the public downloads with the release index and the tested digests first. Keep the v0.1.0 and v0.1.1 entries. A missing or mismatched pin stops the checks. The offline Windows variant always expects the updater to be disabled.

If a case fails, inspect the failing job and rerun it after resolving transient runner errors. A code fix requires a new build from the corrected commit. Confirm that the draft files match the successful run before publishing. The installer checks do not cover macOS distribution or first-time WebView2 setup on a disconnected PC when the runner already has WebView2.

## Release Artifacts

The manual `windows-linux` draft must contain exactly seven installers and two metadata files, `release-index.json` and `release-evidence-ledger.json`. The workflow keeps the witness pack separately in Actions. It creates no public tag and publishes no release.

The collector, verifier, ledger, draft upload and witness commands take `--release-scope windows-linux` or `RELEASE_SCOPE=windows-linux`. Use the same scope throughout recovery. Local commands and older evidence without a scope default to `all` for compatibility. A missing build never changes the expected set.

- Linux:
  - `.AppImage`, `.deb` and `.rpm` are all required for `windows-linux`
  - when updater signing is enabled, the AppImage plus `.AppImage.sig`
- macOS (only with `all`):
  - Apple Silicon `macos` standard `.dmg`
  - Intel `macos-intel` standard `.dmg`
  - when updater signing is enabled, each architecture gets a distinct archive and matching signature. The `darwin-aarch64` and `darwin-x86_64` entries in `latest.json` refer to their respective archives.
- Windows online:
  - normal `.exe` and `.msi` installers
  - when updater signing is enabled, matching `.sig` files
  - `latest.json` prefers the NSIS `.exe` updater path over MSI so the updater stays aligned with the default Windows download path
- Windows offline:
  - offline-WebView2 `.exe` and `.msi` installers renamed with `-offline-webview2`
  - no updater artifacts, because this variant is for disconnected manual installs rather than in-app update delivery

## Publish Verification

- Workflow step: invoked inside `Prepare and verify published release assets`
- Script: `node scripts/release/verify-publish-assets.js`
- Package alias: `npm run release:verify:publish`

The verifier checks:

- the manifests match the selected scope exactly, including both Windows variants
- every staged asset in the per-variant manifests exists in the publish directory
- file sizes and SHA-256 digests still match the staged `release-manifest.json` values
- `release-index.json` matches the collected manifests exactly
- `latest.json` is absent when `sign_updater=false`
- `latest.json` is present and matches the staged updater artifacts when `sign_updater=true`

## Release Evidence Ledger

- Script: `node scripts/release/release-evidence-ledger.js`
- Package alias: `npm run release:ledger`
- Automatic path: `npm run release:publish:assets` writes `release-publish/release-evidence-ledger.json` after verification and before any draft-release upload.

The ledger records:

- the verified release tag, release scope, variant count, artifact count, and updater targets
- pointers to every per-variant `release-manifest.json`
- pointers to the flattened publish assets, `release-index.json`, and optional `latest.json`
- the exact release publication steps and rollback scenarios this repo supports
- the release-process doc, rollback-drill doc, and transfer-fixture evidence used for the rehearsal

Local example:

```bash
npm run release:ledger -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --repo 900Labs/900Project \
  --sign-updater false
```

Local example:

```bash
npm run release:verify:publish -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --sign-updater false \
  --repo 900Labs/900Project
```

## Release Witness Pack

- Script: `node scripts/release/release-witness-pack.js`
- Package alias: `npm run release:witness`
- Process notes: [Release witness pack](release-witness-pack.md)

The witness pack records:

- copied local release evidence from the current checkout
- explicit missing or not-applicable release evidence
- publish-manifest deltas between staged manifests, `release-index.json`, and the current publish directory
- updater provenance facts derived from manifests, `latest.json`, and the verified local publish assets
- the current boundary-regression report
- optional supplied GitHub release state copied from a reviewed JSON snapshot instead of a live network request

Local example:

```bash
npm run release:witness -- \
  --release-scope windows-linux \
  --ledger-path release-publish/release-evidence-ledger.json \
  --output-dir release-witness
```

## Release Candidate Preflight

- Script: `node scripts/release/release-candidate-preflight.js`
- Package alias: `npm run release:candidate`
- The default release tag is the package version prefixed with `v`.
- Output contract: one machine-readable JSON report on stdout. The process exits nonzero only when a required preflight check fails.

The candidate preflight checks:

- `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` all carry the version that matches the release tag without the leading `v`
- the local git tag is absent
- the remote `origin` tag is absent when `--check-remote-tags true` is enabled
- public metadata files are present: `LICENSE`, `NOTICE`, `CODE_OF_CONDUCT.md`, `GOVERNANCE.md`, `SECURITY.md`, `SUPPORT.md`, `README.md`, issue templates, and the pull request template
- `.github/workflows/release.yml` exposes `release_tag`, `release_scope`, `publish_release`, `sign_updater`, and `notarize_macos`
- the release workflow still invokes `scripts/release/release-publish-assets.js`
- the release boundary regression pack passes and is embedded in the candidate report
- GitHub repo visibility is public, or is reported as an explicit `action_required` item when `--allow-private true` is used for pre-tag dry runs

For the current public repository, run the preflight against the candidate checkout before building:

```bash
npm run release:candidate
```

For offline work, use `--check-remote-tags false` and supply the known repository visibility. Verify the remote tag before creating a draft.

## Release Publish and Recovery Script

- Workflow steps:
  - `Prepare and verify published release assets`
  - `Upload verified release assets`
- Script: `node scripts/release/release-publish-assets.js`
- Package alias: `npm run release:publish:assets`

The publish/recovery script wraps three actions behind one repo-owned entrypoint:

- collect staged artifacts into `release-publish/` and write `release-index.json`
- optionally rebuild `latest.json` from the staged updater artifacts
- verify the publish directory, write `release-evidence-ledger.json`, then optionally create or update the draft GitHub release and upload the verified files

Sprint 77 hardens this as one atomic boundary:

- download and publish roots must be canonical, non-symlinked, and non-overlapping
- collection, updater generation, verification, and ledger generation happen in a sibling temporary directory
- a failure preserves the prior known-good publish directory
- an existing GitHub release must be confirmed as a draft; authentication, permission, rate-limit, network, or malformed responses never fall through to release creation
- upload uses the exact verified inventory, rechecks size/digest immediately before `gh`, and does not use `--clobber` by default

## Boundary Regression Pack

- Script: `node scripts/release/release-boundary-regressions.js`
- Package alias: `npm run release:boundary`
- Process notes: [Release boundary regressions](release-boundary-regressions.md)
- Output contract: one repo-owned machine-readable JSON report on stdout on both success and failure, with the process exit status carrying pass/fail

What it proves:

- capability scope across `src-tauri/capabilities/default.json`, `src-tauri/tauri.conf.json`, `src-tauri/src/lib.rs`, and the current Tauri dependency surface
- updater build gating for unsigned/dev-style builds, signed-but-misconfigured no-endpoint builds, and the `windows-offline` variant through the real `resolveTauriBuildInvocation(...)` path
- release workflow `run: node scripts/...` commands still point at script files that exist in the repo, including `scripts/release/release-publish-assets.js`
- workflow-step secret scoping plus child-process env scoping for updater, notarization, and publish-token inputs
- continued absence of generic filesystem, shell, process, opener, CLI, or store Tauri plugin surfaces
- exact production and development CSP policies
- structured workflow/job/step secret scope from parsed YAML, including bracket-form GitHub expressions
- shell-wrapped, quoted, continued, and option-prefixed Node script references
- Tauri `mainBinaryName`, Cargo `default-run`, and the explicit `[[bin]]` select `nine-hundred-project` for desktop builds. Cargo discovers the maintenance tools under `src/bin/` for explicit `cargo run --bin` commands.
- Runtime updater disabled reasons are still anchored by the Rust updater tests; this boundary command is intentionally the build-path and workflow/env verifier.

Expected fail conditions:

- the default capability grows beyond `core:default` plus `dialog:default`
- the app runtime starts initializing or depending on generic Tauri escape-surface plugins
- the release workflow references a missing repo script such as the old `scripts/release/publish-release-assets.js` typo instead of `scripts/release/release-publish-assets.js`
- standard or offline release builds receive updater signing/runtime env
- non-notarized build steps receive Apple signing or notarization env
- publish-preparation steps receive `GH_TOKEN` instead of leaving it confined to the final upload step
- notarized child builds stop materializing `APPLE_API_KEY_CONTENT` into a temp `APPLE_API_KEY_PATH`
- signed updater builds stop failing when neither `NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS` nor `GITHUB_REPOSITORY` is configured
- `windows-offline` starts loading updater config or stops using the offline WebView2 bundle config

Supported recovery flags:

- `--publish true` uploads the verified assets to a draft. Pass `--target-sha <reviewed-commit-sha>` and run the command from a checkout at that commit. The publisher checks the draft target and verifies each uploaded digest.
- `--skip-collect true`: reuse the existing `release-publish/` directory instead of rebuilding it from `release-downloads/`
- `--skip-updater-manifest true`: keep the existing `latest.json` instead of rebuilding it from the staged updater artifacts

Local example:

```bash
npm run release:publish:assets -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --repo 900Labs/900Project \
  --sign-updater false
```

## Secrets

- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`

These are only required when `sign_updater=true`. The workflow deliberately keeps draft-release creation separate from updater signing so forks and contributor repos can still exercise the standard bundle path without production signing material.

When `notarize_macos=true`, the workflow also expects:

- Required for signing:
  - `APPLE_CERTIFICATE`
  - `APPLE_CERTIFICATE_PASSWORD`
- Required for Apple ID notarization:
  - `APPLE_ID`
  - `APPLE_PASSWORD`
  - `APPLE_TEAM_ID`
- Required for App Store Connect API-key notarization:
  - `APPLE_API_KEY`
  - `APPLE_API_ISSUER`
  - one of:
    - `APPLE_API_KEY_CONTENT`
    - `APPLE_API_KEY_PATH`

Repo variables supported for optional non-secret metadata:

- `APPLE_API_KEY_PATH`
- `APPLE_SIGNING_IDENTITY`
- `APPLE_PROVIDER_SHORT_NAME`

Recommended GitHub Actions setup:

- Use `APPLE_API_KEY_CONTENT` for GitHub-hosted CI and release runners rather than `APPLE_API_KEY_PATH`. The release helper writes the secret contents to a reviewed temporary `AuthKey_<key-id>.p8` file, prefers that content when both content and path are present, and deletes the temporary file after the build process exits.
- Keep `APPLE_API_KEY_PATH` for trusted local maintainer runs or self-hosted runners where the key already exists on disk.
- Use `npm run release:verify:publish` after downloading workflow artifacts locally if a maintainer wants the same structural verification outside GitHub Actions.
- Use `npm run release:ledger` when a maintainer needs to rebuild only the evidence file after a verified local recovery path or to inspect the release pointers before upload.
- Use `npm run release:witness` when a maintainer or reviewer needs one auditable release-provenance folder instead of manually cross-referencing `release-evidence-ledger.json`, `release-index.json`, `latest.json`, and boundary output by hand.
- Use `npm run release:publish:assets` for the actual release-recovery drills so the workflow publish path and the maintainer recovery path stay on the same script contract.

## Repo Variables and Build-Time Updater Inputs

- Repo variable: `TAURI_UPDATER_PUBLIC_KEY`
  - required when `sign_updater=true`
  - injected into the build as `NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY`
- Optional environment override: `NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS`
  - if omitted, the release helper derives the GitHub Releases `latest.json` URL from `GITHUB_REPOSITORY`
- Release helper behavior:
  - updater config is stripped from non-updater builds such as `windows-offline`
  - updater signing keys are also stripped from non-updater child builds even if a maintainer or workflow step accidentally sets them too broadly
  - updater config is also stripped from standard unsigned/manual builds unless `sign_updater=true`
  - the shell therefore shows an explicit disabled state for builds that intentionally do not embed updater metadata

## Current Operator Checklist

1. Select the reviewed commit for the release rehearsal. For the public release, confirm the selected commit is on main.
2. Run `./scripts/verify-local.sh`.
3. Confirm the sprint notes and `LEARNINGS.md` are up to date.
4. Run `npm run release:candidate` and check the reported version, tag availability and repository visibility.
5. Confirm that the intended tag is available, or that an existing draft belongs to this exact commit.
6. Trigger the `Release` workflow with the intended `release_tag` and `release_scope`.
7. Set `sign_updater=true` only when the updater signing secrets are available and the release should emit `latest.json`.
8. Set `notarize_macos=true` only with the `all` scope when the Apple signing certificate and one complete notarization auth mode are configured.
9. Set `publish_release=true` when the workflow should create or update a draft GitHub release instead of leaving assets only in the workflow run.
10. Inspect the draft release or downloaded workflow artifacts:
   - verify the offline Windows artifact names end with `-offline-webview2`
   - check that the index, ledger and witness agree on `release_scope` and verify the full installer inventory
   - verify `latest.json` exists only when updater signing was enabled
   - inspect `release-evidence-ledger.json` and confirm it points at the expected manifests, publish assets, and rollback drill
   - generate `release-witness/release-witness.json` and confirm the witness pack agrees with the local publish directory before reviewer handoff or release signoff
   - rerun `npm run release:publish:assets` locally if you downloaded the release artifacts outside the GitHub workflow and want the same collect, manifest, checksum, and draft-release logic before publication
   - if macOS notarization was enabled, validate the DMG or unpacked app with the usual maintainer-side Apple verification commands before public release
   - if a signed updater-capable build was produced, open the app and confirm the updater panel reports an enabled state instead of a missing-config reason
   - for a Mac build, run `npm run release:verify:native-bundle` to check the app executable and desktop commands
   - confirm every [installer case](#windows-and-linux-installer-verification) passed, including the backup, restore and PDF checks
   - compare the tested SHA-256 digests with the actual draft downloads
11. Leave the release in draft until the owner approves publication and any signing requirements for the selected platforms are satisfied.

## First Public v0.1.0 Checklist (historical)

The original v0.1.0 installers are broken. Keep this checklist for historical reference only.

1. Confirm the branch and working tree:

```bash
git status --short --branch
```

2. Run the baseline local verifier:

```bash
./scripts/verify-local.sh
```

3. Run the local candidate dry run while the repo is still private:

```bash
npm run release:candidate -- --release-tag v0.1.0 --allow-private true --check-remote-tags false --repo-visibility private
```

4. Get maintainer approval to make the GitHub repository public. Do not change visibility from the preflight script.
5. After visibility is public, run the final candidate gate. This command must use the default remote tag and GitHub visibility checks:

```bash
npm run release:candidate -- --release-tag v0.1.0
```

6. Get maintainer approval before creating and pushing the release tag:

```bash
git tag v0.1.0
git push origin v0.1.0
```

7. Trigger `.github/workflows/release.yml` with `release_tag=v0.1.0` and the reviewed `publish_release`, `sign_updater`, and `notarize_macos` inputs.

## Recovery Drills

See [Release rollback drill](release-rollback-drill.md) for the maintainer-oriented rehearsal path and the evidence checklist that should accompany any recovery run.

### One bad staged artifact

1. Download the full staged artifact set from the relevant `Release` workflow run into `release-downloads/`.
2. Rebuild or otherwise obtain the corrected bundle output for the affected variant.
3. Restage that variant into the matching subdirectory so the corrected files and corrected `release-manifest.json` stay together:

```bash
node scripts/release/stage-release-artifacts.js \
  --release-tag v0.1.1 \
  --variant windows-online \
  --bundle-root src-tauri/target/release/bundle \
  --output-dir release-downloads/900project-windows-online-v0.1.1 \
  --sign-updater false
```

4. Rebuild and verify the flattened publish directory:

```bash
npm run release:publish:assets -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --repo 900Labs/900Project \
  --sign-updater false
```

5. Upload the verified assets without recollecting or rewriting `latest.json` again:

```bash
npm run release:publish:assets -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --repo 900Labs/900Project \
  --sign-updater false \
  --publish true \
  --target-sha "$(git rev-parse HEAD)" \
  --skip-collect true \
  --skip-updater-manifest true
```

Do not patch only `release-publish/` when a staged artifact changes. The corrected file must travel with the corrected per-variant `release-manifest.json`.

### One failed updater manifest or note change

This example applies only to signed updater builds. Skip it for the manual v0.1.1 draft.

1. Keep the corrected `release-downloads/` and `release-publish/` directories.
2. Rerun the publish script with `--skip-collect true` but without `--skip-updater-manifest true` so `latest.json` is rebuilt from the staged updater artifacts:

```bash
npm run release:publish:assets -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --repo 900Labs/900Project \
  --sign-updater true \
  --skip-collect true
```

### Interrupted draft-release publish

1. Reuse the already-verified `release-publish/` directory.
2. Rerun only the verified upload pass:

```bash
npm run release:publish:assets -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --repo 900Labs/900Project \
  --sign-updater false \
  --publish true \
  --target-sha "$(git rev-parse HEAD)" \
  --skip-collect true \
  --skip-updater-manifest true
```

## Known Release Gaps

- The updater client is now wired into the app runtime, but it only becomes active in builds that embed the public key and updater endpoints. Unsigned/dev builds and the offline Windows installer intentionally remain updater-disabled.
- The workflow now represents the macOS signing/notarization credential contract, but it still depends on maintainer-provided Apple credentials and a real notarized release rehearsal outside CI. The Sprint 36 branch preflight run `28619593931` confirmed Linux and both Windows variants succeed, while macOS still fails immediately when `APPLE_CERTIFICATE` is not configured.
- Release recovery is now repo-owned, but one-bad-artifact recovery still assumes a maintainer can reproduce or otherwise obtain the corrected bundle output for the affected variant before restaging it.
- The publish verifier and evidence ledger prove structure, checksums, updater-manifest consistency, and rollback pointers, but they do not replace maintainer-side platform trust checks such as Apple notarization inspection or installer launch smoke tests.
- Browser E2E does not prove native Tauri IPC, asset-protocol, WebView CSP, or PDF viewer behavior.
- Release builds check the executable for the workspace and app-lock Tauri commands and reject maintenance CLI usage banners. The macOS check reads the executable inside the `.app`, and Linux and Windows check the executable Tauri uses to build the installers. Run `npm run release:verify:native-bundle` to repeat the `.app` check locally.
- The `all` scope produces separate Apple Silicon and Intel macOS artifacts. Universal macOS binaries remain out of scope for the current release contract.
