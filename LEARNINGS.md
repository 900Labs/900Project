# Learnings

This file is mandatory sprint context. Read it before each sprint and update it after each sprint.

## Sprint 0-1 Bootstrap

- Tauri v2 compile-time context generation fails if required icon assets are missing or malformed. Even `cargo check` needs a valid RGBA PNG at the configured icon path.
- `rusqlite` count queries should read into `i64` and then convert, not directly into `usize`.
- In this environment, `pnpm` was not installed even though Node was present. Local bootstrap validation used `npm`, but the repo contract remains `pnpm`; do not silently switch package-manager policy without updating docs and CI.
- `svelte-check` is currently the reliable source of truth for Svelte + TypeScript validation in this repo. Standalone `tsc` generated noisy build artifacts without adding useful signal for the current scaffold, so the TypeScript config now sets `noEmit`.
- CI and local workflow must stay aligned with actual package-manager availability. If `pnpm` lockfile policy is not yet fully established, do not leave CI pinned to `--frozen-lockfile` on a missing lockfile.
- `Cargo.lock` should be committed for this repo because it ships an application, not a reusable Rust library.
- When bootstrapping open-source repos, contributor workflow docs are part of the product. Do not treat them as optional polish.

## Sprint 2 Core Entities and Search

- `TaskTreeNode` should stay a flat hierarchy-row payload with `depth` and `path`; do not silently switch frontend and backend between flat and nested tree shapes.
- `TaskUpdateRequest` must include `project_id`, and the backend should validate that the update stays within the task's existing project. That check closes off an easy future sync/import integrity bug.
- FTS `MATCH` input should be normalized before it hits SQLite. Passing user text straight into `MATCH` is fragile and makes search behavior harder to reason about.
- Invalid Svelte block syntax can present as tooling weirdness instead of a clean compiler error. In this sprint, `{#if expr as value}` was wrong; `{@const value = expr}` followed by `{#if value}` was the correct shape.
- In this Codex desktop execution environment, Node-based validation commands intermittently remained open without diagnostics, even when simple Rust checks completed normally. Treat that as an environment troubleshooting item, document it, and rerun the same commands in a normal terminal before assuming the repo is broken.
- `actions/setup-node` with `cache: pnpm` requires a committed `pnpm-lock.yaml`. Until the repo actually carries that lockfile, keep CI install steps explicit and do not enable pnpm cache assumptions.
- Linux CI for Tauri is not just Rust toolchain plus Node. `cargo check` itself will fail on Ubuntu runners without the GTK/WebKit/pkg-config dependencies installed first.
- Tauri AppImage bundling needs an explicit square bundle icon in `tauri.conf.json`. A compile-time icon alone is not enough for Linux packaging, and a missing bundle icon will fail late in the smoke build after the binary already compiled.

## Sprint 3 List and Kanban Workflow

- Keep task workflow derivation in a helper module instead of letting `App.svelte` absorb all the ordering and filtering rules. The shared list/Kanban logic is already complex enough to deserve isolated tests.
- For the current schema, the safest way to persist board movement is to treat `position` as a project-wide ordering field and replay deterministic `task_update` operations. That keeps `change_log` history correct without inventing a new backend command too early.
- Parent-task validation must stay stricter than the UI. Even if the current interface only offers same-project parent choices, the backend still needs to reject self-parenting and cross-project parent references.
- In this Codex desktop environment, `npm run build`, `npm run lint`, and `npm run test` can stall after printing only the startup banner, with no diagnostics. When that happens, capture the timeout explicitly in sprint notes instead of pretending the checks ran cleanly.

## Sprint 4 Read-only Gantt

- Timeline math should live in a dedicated helper module from the start. Date normalization, zoom buckets, and range padding are too easy to break when they are mixed into the Svelte template.
- A read-only Gantt does not need new backend commands if the underlying task contracts already carry `start_date`, `due_date`, and milestone dates. Prove the renderer first, then add interactive mutation APIs later.
- Unscheduled tasks should stay visible in product messaging even when they are omitted from the timeline itself. Counting and calling them out is better than fabricating fake schedule bars.
- Milestones need a real vertical band height based on milestone count. A single fixed milestone lane looks fine until the second milestone appears and starts overlapping.

## Sprint 5 Time Tracking, Dashboard, Templates, and Export

- Treat local-only tables as a product boundary, not just a schema detail. `timer_state`, `app_settings`, `project_templates`, and `recurring_task_rules` should keep distinct semantics from sync-participating history.
- Project templates should apply inside the same transaction as project creation. If starter labels, tasks, or milestones are seeded separately, partial template application becomes an easy integrity bug.
- Even local-only product flows benefit from deterministic history when they create sync-participating entities. Template-seeded tasks, labels, and milestones should still append `change_log` entries.
- The first Rust PDF exporter can be intentionally plain if the contract is stable. Cross-platform deterministic output is more important right now than a high-fidelity layout engine.
- Timer lifecycle tests need to cover the full start, pause, resume, and stop path. The edge cases mostly live in elapsed-time accumulation, not in the command registration layer.
- In this Codex desktop environment, `npm run check`, `npm run lint`, and `npm run build` again stalled after their startup banners during Sprint 5. Keep treating CI as the reliable frontend validation source when local Node tooling shows that pattern.
- For crowded local environments, isolating Rust validation with `CARGO_TARGET_DIR=/tmp/<unique-dir>` is materially more reliable than fighting stale Cargo build locks in the default target directory.

## Sprint 6 Backup, Export/Import, and Merge UX

- Backup must respect SQLite's live-WAL reality. A backend-owned SQLite backup path is safer than copying only the main database file.
- Bundle validation should happen before any import writes. A simple manifest plus payload checksum catches a large class of transfer corruption cheaply.
- `change_log` ancestry is useful even before full sync exists. Matching imported and local change-log entry IDs is enough to distinguish safe replay from edit-vs-edit and delete-vs-edit conflicts.
- If a table is meant to be portable, its write path must participate in portability discipline. `time_entries` needed `change_log` writes before bundle history could be trustworthy.
- Sprint 6 import logic is more maintainable when it treats local-only tables and sync-participating tables differently from the start, even if the first UI only exposes conflict reporting instead of full manual resolution.

## Sprint 7 MVP Hardening

- A workspace lock is only meaningful if the backend enforces it. Hiding locked data in the frontend is not enough because every existing Tauri command remains callable unless `AppState` blocks them centrally.
- `app_settings` is flexible enough to hold lock configuration, but generic raw settings editing becomes risky once some keys carry security semantics. Prefer purpose-built settings UI once a key stops being a harmless preference.
- Unused Tauri plugins and default capabilities are real attack-surface debt. If the frontend is not calling a plugin, remove it instead of leaving it enabled "just in case."
- CI concurrency is worth adding early. Sprint branches can easily trigger duplicate push and PR runs otherwise, especially for the slower Tauri smoke build.
- The repo can keep `pnpm` as the policy while still letting local verification fall back to `npm` in constrained environments, but that fallback needs to be explicit and documented so contributors do not mistake it for a tooling-policy change.
- In this Codex desktop environment, `npm run test` and `npm run check` again stalled after printing only their startup banners during Sprint 7. Treat GitHub CI as the authoritative frontend signal when this specific local pattern repeats.
- Rust validation should be serialized even with isolated target dirs. Running `cargo check` and `cargo test` in parallel still creates avoidable lock contention and slows the sprint closeout path.

## Sprint 8 Interactive Gantt

- Dependency editing can stay on the existing task model and `task_update` path as long as backend dependency CRUD validates self-links, cross-project links, duplicate live rows, and supported dependency types. That preserves `change_log` discipline without inventing a second scheduling write path.
- Critical-path highlighting is safer as a best-effort DAG computation over the visible scheduled subset than as a forced global answer. When the dependency graph cycles, returning no highlight is better than rendering a fake critical path.
- In this Codex desktop environment, the Node-tooling stall is broader than one script or Node version. During Sprint 8, `npm run test`, `npm run check`, Node-20 `npm run check`, targeted `npx eslint`, and single-file `npx vitest` all stayed open after startup with no diagnostics. Capture the exact commands in sprint notes and use CI as the authoritative frontend signal.
- Frontend dependency drift is hard to reason about when CI floats package resolution independently of local `node_modules`. During Sprint 8, CI resolved a newer `svelte-check` toolchain that required an explicit shared `svelte.config.js` path and exposed a nullable helper bug that local stalled runs never surfaced. Once `pnpm-lock.yaml` exists, switch CI and release installs back to `--frozen-lockfile` with pnpm caching.
- Tauri package alignment is a separate constraint from generic lockfile stability. The smoke build failed until `@tauri-apps/api` and `@tauri-apps/cli` were pinned to the same `2.10` minor line as the Rust `tauri` crate resolved in `Cargo.lock`.

## Sprint 9 Recurrence and Budgets

- Generated tasks need explicit recurrence provenance columns and a unique `(recurrence_rule_id, recurrence_key)` guard. Since schema 6, rule definitions and tombstones are portable too, so catch-up remains idempotent and future recurrence behavior survives project transfer.
- If money affects merge/export behavior, treat it like any other sync-participating entity instead of burying it under project metadata. Dedicated `budget_categories` and `budget_allocations` tables make integer-only budget math and donor-link history much easier to reason about than ad hoc JSON.
- Date-based recurrence is easier to keep deterministic than timestamp-based recurrence for this product. ISO `YYYY-MM-DD` rule anchors line up with existing task date fields and avoid timezone noise in offline desktop catch-up logic.
- In this Codex desktop environment, Sprint 9 again hit the same frontend validation stall on `npm run check`: the command printed the startup banner for `svelte-check --tsconfig ./tsconfig.json` and then produced no diagnostics before manual interruption. Keep CI as the authoritative frontend signal when this pattern repeats.

## Sprint 10 Reporting and Calendar

- Report reconstruction is easier to keep deterministic when it treats `change_log` as the source of truth for scope and completion history instead of trying to infer trend lines from the current `tasks` table alone.
- Calendar month views should project start dates, due dates, and milestones as separate dated events. Reusing Gantt-style spans in the month grid adds complexity quickly and makes small-screen rendering worse.
- Keep reporting assumptions explicit in docs when the schema does not yet model work calendars or sprint boundaries. The current utilization report uses a fixed 28-day window and weekday `8h/day` capacity, and the velocity report groups by final completion week for tasks that are still done.
- In this Codex desktop environment, Sprint 10 repeated the local Node tooling hang on `npm exec tsc -- -p tsconfig.json --noEmit`, which produced no diagnostics before manual interruption. Treat frontend CI and normal-terminal reruns as the reliable verification path when this pattern appears.

## Sprint 11 Attachments, i18n, and RTL

- Content-addressed attachments are only trustworthy if the backend verifies blob bytes against the stored SHA-256 during both export and import. File names and storage paths are just presentation details.
- Locale expansion is easier to keep stable when translated template names, sectors, calendar labels, and task-status labels are derived from stable IDs and enums instead of being persisted as localized database values.
- In this Codex desktop environment, Sprint 11 repeated the no-diagnostics Node stall for `npm run check`, `npm run test -- src/lib/i18n.test.ts`, and even `npm exec prettier -- --write ...`. Keep documenting the exact command and use CI or a normal terminal as the authoritative frontend signal.
- Plain `cargo test --manifest-path src-tauri/Cargo.toml` reached a stuck `rustdoc --test` phase in this environment after all unit tests had already passed. The reliable local Rust closeout command for this repo is now `cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`.

## Sprint 12 File Dialogs and Import Polish

- The Tauri dialog plugin is a three-part integration: JS package, Rust plugin initialization, and `dialog:default` capability permission. Missing any one of those pieces produces a shell-level feature that looks coded but is not actually callable.
- Suggested export and bundle paths should preserve manual user overrides. A reactive Svelte default that recomputes on every project refresh will silently clobber user-chosen destinations unless it tracks the last suggested value explicitly.
- In this Codex desktop environment, direct `npm exec` invocations for `svelte-check`, `eslint`, `vitest`, and `vite build` produced reliable frontend validation even when `pnpm run ...` remained inconsistent. Keep the repo policy on `pnpm`, but provide an explicit `VERIFY_FRONTEND_RUNNER=npm-exec` escape hatch for local verification instead of re-learning the same environment limitation.
- `pnpm install --frozen-lockfile` validates importer specifiers exactly, not just resolved versions. If `package.json` changes a dependency from a range like `^2.7.1` to an exact pin like `2.7.1`, the matching `specifier:` entry in `pnpm-lock.yaml` must be updated or CI will fail before tests even start.

## Sprint 13 Attachment Preview and Blob Cleanup

- Attachment open/reveal flows should stay backend-owned and attachment-ID-based. Exposing a generic shell open API from the frontend would widen the capability surface far more than this product needs.
- Content-addressed blob cleanup must be driven by the set of live SHA-256 references, not by the delete event alone. Two attachment rows can legitimately share one blob, so removing the file on the first delete is a data-loss bug.
- When preserving a broken `.git` directory for debugging, do not leave the backup inside the repo without excluding it. Git will treat it as a huge untracked tree and make `status` and other closeout commands look broken again.

## Sprint 14 CI Dedup and Workflow Hygiene

- If a sprint branch is guaranteed to become a pull request quickly, raw branch-push CI is mostly duplicate noise. Running CI on PRs to `main` plus the post-merge `main` push keeps the same safety signal with fewer duplicate GitHub Actions runs.
- GitHub Actions concurrency keys should use `github.head_ref || github.ref_name` when a workflow runs on both `pull_request` and `push`. Mixing `github.event.pull_request.head.ref` with `github.ref` looks equivalent but produces different strings and quietly defeats deduplication.

## Sprint 15 GitHub Actions Runtime Refresh

- Do not guess at current action majors when a runner deprecation warning appears. Query the official action releases first, then confirm the `runs.using` runtime from the action metadata before changing workflow versions.
- Runtime refreshes should update both CI and release workflows in the same sprint if they share the same action stack. Leaving one workflow on the deprecated runtime just recreates the warning in a less frequently used path.

## Sprint 16 Manual Merge Guard

- On private repositories without the required GitHub plan features, `gh pr merge --auto` does not enforce a green-check gate by itself. If the repo lacks protected-branch enforcement, the PR can merge while checks are still running.
- When post-merge `main` workflows use concurrency on `main`, an older `main` run can be cancelled by a newer merge. A maintainer-side merge guard should watch the `main` run that matches the actual merge commit SHA, not just "the latest main run".
- In `zsh`, `status` is a read-only special variable for the last exit code. Shell scripts that want to capture an explicit command result should use a different name such as `exit_code`.
- Immediately after a PR branch push, `gh pr checks` can briefly report "no checks reported" before the new workflow run attaches to the PR. A merge guard should treat an empty status rollup as another pending state, not as a hard failure.

## Sprint 17 Integrity and Validation Hardening

- Conflict-copy files named like `* 2.*` and `* 3.*` can silently preserve stale source and docs snapshots in the working tree. Compare them before deletion, but keep the repo tree free of those duplicate artifacts once the intended tracked files are confirmed.
- Prefer the `packageManager`-pinned pnpm script for local verification. A broken global `pnpm` shim should not block the repo when the pinned pnpm package is already present in the local pnpm store.
- A pnpm store can have the pinned CLI package while still missing package tarballs needed to rebuild `node_modules`. When that happens, repair the install with the pinned pnpm path and keep the lockfile frozen instead of changing package-manager policy.
- Task hierarchy and dependency graph rules need backend enforcement in both command paths and import paths. UI-only prevention is not enough because bundles and future sync can introduce records without using the current Svelte controls.
- Local-only `timer_state` can still become an integrity problem when sync-participating tasks/projects are deleted. Block deletion while a timer is active rather than leaving the timer pointing at a soft-deleted task.
- Attachment metadata and blob writes must be ordered so validation failure does not leave a new orphaned blob. Validate project/task ownership first, insert metadata and history in the transaction, then write the content-addressed blob before commit.

## Sprint 18 In-App Import Conflict Resolution

- Keep the first bundle import pass analysis-only even after adding resolution actions. The shell should collect explicit per-record decisions and then retry the same import path; that preserves the no-partial-write contract and keeps backend validation simpler.
- `change_log.operation` is schema-constrained to `insert`, `update`, or `delete`. Synthetic merge-resolution entries should therefore use an allowed operation like `update` and store the resolution-specific metadata in `field_changes` instead of inventing a new operation name.
- Exact same-bundle retry suppression is easiest to reason about when the local resolution entry records the resolved incoming change-log ID. Future imports can then skip only that already-reviewed incoming state without pretending later divergent bundles are automatically safe.
- Attachment blob restoration should follow the final live attachment rows after merge decisions and resolutions, not the raw incoming payload list. Otherwise skipped incoming attachments can still leave fresh orphan blobs on disk.
- Conflict resolutions must echo the reviewed conflict fingerprint, not just entity ID and strategy. Validate local/incoming versions plus change-log IDs on retry so a path edit, bundle replacement, or intervening local edit cannot apply an old decision to a different conflict.
- Delete-vs-edit conflict reports need directional operation metadata. A generic reason label is not enough for a user to know whether keep-local or use-incoming will preserve an edit or apply a delete.

## Sprint 19 Conflict Detail UX

- Conflict-detail payloads should be generated in Rust, not reconstructed in the shell. Sending `display_name`, `project_id`, `related_task_id`, and `field_diffs` keeps reviewer-visible merge context deterministic across platforms and future clients.
- Deleted-side field values should stay `null` in the conflict payload and be rendered as a localized deleted-state label in the frontend. That keeps the transport contract honest and avoids inventing fake field content for deleted rows.
- First-pass field labels inside conflict diffs can stay backend-authored English strings if the boundary is documented clearly. The shell chrome can still be localized now while full per-field catalog coverage is deferred deliberately instead of drifting by accident.
- In this Codex desktop environment, direct `./node_modules/.bin/vitest ...` and `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json` again sat silent until manual interruption during Sprint 19. Keep CI or a normal terminal as the authoritative frontend verification path when that no-output pattern repeats.

## Sprint 20 Attachment Conflict Actions

- For conflict-detail localization, the backend should keep sending a stable machine field key plus a human fallback label. The shell can then localize known keys without taking ownership of conflict diff generation away from Rust.
- Attachment-conflict actions should stay attachment-ID-based and reuse the existing backend `open` and `reveal` commands. Do not widen the shell boundary with generic file-path actions just to improve the conflict drawer.
- Local attachment actions only make sense when the local row still exists. Gate open/reveal affordances off the directional conflict metadata instead of letting a delete-vs-edit conflict offer buttons that must fail.
- In this Codex desktop environment, Sprint 20 again saw silent local Node hangs, including `./node_modules/.bin/vitest run src/lib/i18n.test.ts` and `npm exec -- eslint src/App.svelte src/lib/i18n.ts src/lib/i18n.test.ts`. Treat CI or a normal terminal as the authoritative frontend signal when both local-bin and npm-exec paths stall without diagnostics.

## Sprint 21 Attachment Reassignment

- Deleted-task attachment links are already representable with the existing payload shape: `task_id !== null` plus `task_title === null`. Reassignment UI does not need a schema expansion if the backend already hides deleted task titles consistently.
- Attachment update writes should reuse the existing `attachments` versioning and `change_log` contract instead of inventing a special-case repair path. Reassignment is still an ordinary metadata update.
- `fetch_attachment` and `list_attachments` must apply the same deleted-task join rule. If one path hides deleted task titles and the other still resolves them, the shell will show inconsistent attachment scope state during repair flows.

## Sprint 22 Release Automation

- Treat release variants as first-class workflow inputs instead of trying to infer them from one generic cross-platform bundle job. The offline Windows installer and updater-signed online builds have different rules and should not share implicit staging logic.
- Rename the offline Windows installers before publication, not in the Tauri product metadata. The product name and default installer names should stay stable in-app; the release layer is where coexistence with the normal Windows installer matters.
- Static `latest.json` generation should consume the actual staged `.sig` files at publish time, not just manifest metadata. The signature contents are the updater contract; paths or file names alone are not enough.
- Prefer the Windows NSIS `.exe` installer over MSI for updater publication. The repo's packaging ADR already treats NSIS as the primary Windows download path, and the updater JSON only supports one URL per target.
- Pin release runners when artifact architecture matters. `macos-latest` can drift between architectures; a static updater target such as `darwin-aarch64` needs an explicit runner label instead of a floating alias.

## Sprint 23 Attachment Preview and Incoming Inspection

- Keep inline attachment preview behind backend-owned attachment commands. The shell should request a reviewed `AttachmentPreview` payload by attachment ID or reviewed import-conflict context, not read arbitrary file paths directly.
- Incoming bundle attachment inspection should stay tied to the reviewed conflict set. Cache the current bundle path plus incoming attachment metadata in app state, and clear that context on workspace switches or conflict-free imports so stale bundle retries cannot inspect the wrong file.
- Open and reveal actions for incoming bundle attachments should materialize a temporary file only on demand and only after re-reading the archived bytes and re-checking the stored SHA-256. Preview, open, and reveal do not need three separate archive formats or generic temp-file plumbing.
- Frontend conflict test fixtures must preserve explicit `null` overrides instead of collapsing them through `??` defaults. For attachment conflict coverage, `incoming_attachment: null` is a real delete-side case, and masking it can make local review look clean while CI still catches the wrong expectation.
- On this Mac, `compressed,dataless` placeholders can live inside `node_modules`, not just repo source files. When `svelte-check`, `eslint`, `vitest`, `vite build`, or `node -e "import('./vite.config.ts')"` sits at 0 percent CPU with no diagnostics, inspect `find node_modules -flags +dataless` and hydrate the remaining package files before assuming the repo change is the problem.

## Sprint 24 Updater Client Integration

- Tauri's updater plugin can stay backend-owned even when the shell drives the UX. Initialize the plugin once, then use `UpdaterExt::updater_builder()` from Rust commands so public keys, endpoints, and install flow remain outside the frontend capability surface.
- Updater-capable and updater-disabled builds must be explicit product states, not accidental side effects. Strip updater config from non-signed or offline variants at build time and surface a reviewed disabled reason in the shell instead of letting "check for updates" fail opportunistically.
- In this Codex desktop environment, local Node 22 runs can fail before project code loads with `ERR_INVALID_PACKAGE_CONFIG` while resolving pnpm-installed tool packages such as `svelte-check`, `eslint`, or `typescript`. Treat that separately from the older silent-stall pattern and document the exact command before assuming the sprint change introduced a frontend regression.

## Sprint 25 macOS Notarization Plumbing

- Keep Apple release credentials normalized in the repo's release helper, not in opaque workflow shell. The Tauri contract is exact enough that the helper can validate it once and keep the workflow YAML readable.
- For GitHub Actions, prefer a repo secret containing the raw App Store Connect `.p8` contents over a runner-specific path. Materialize `APPLE_API_KEY_CONTENT` into a temporary `AuthKey_<key-id>.p8` file only for the macOS child build process, then delete it immediately after `tauri build` exits.
- Apple ID and App Store Connect API-key auth should stay explicit, mutually complete modes. If any field for one mode is present, fail fast on missing siblings instead of letting Tauri error later with a less actionable message.
- Apple signing and notarization secrets should be scoped to the notarized macOS workflow step itself, not merely stripped before spawning the child build. If both API-key content and path are present, prefer the secret content so a stale runner-local path cannot override the reviewed CI credential.

## Sprint 26 Release Asset Verification

- Release workflow checklists are not enough once publish logic spans per-variant manifests, flattened asset copies, and optional updater metadata. Add a repo-owned verifier that can be run both in CI and locally so the release contract stays executable instead of drifting into prose.
- Treat `release-index.json` and `latest.json` as derived artifacts that should be regenerated and then re-verified against staged files. If the publish directory can no longer prove its own manifests and updater payload, fail before touching the GitHub draft release.
- The offline Windows suffix rule should be enforced again at publish verification time, not only during staging. Release invariants that matter to distribution should be checked at every layer where files can be renamed or copied.

## Sprint 27 Attachment Conflict Compare

- Side-by-side attachment review should stay derived from the existing conflict payload. Reusing backend-authored `field_diffs` and attachment preview commands is safer than inventing a second compare-specific IPC contract.
- Compare mode should share the same preview loader helpers as the single-preview buttons. That keeps caching, error handling, and capability boundaries aligned instead of letting local and incoming compare paths drift.
- In this Codex desktop environment, targeted `./node_modules/.bin/vitest run src/lib/attachments.test.ts src/lib/i18n.test.ts` again stayed silent until manual termination. Kill hung validation processes explicitly and rely on CI or a normal terminal for the authoritative frontend signal when this no-output pattern repeats.

## Sprint 28 Attachment Hybrid Resolution

- Hybrid attachment merge should stay attachment-specific and field-bucketed. Mixing local and incoming state generically across all entities is far riskier than a narrow file-versus-details split for attachments.
- Backend validation must own hybrid eligibility, not just the shell. The UI can hide unsupported strategies, but Rust still needs to reject hybrid requests that are not live attachment edit conflicts with both content and metadata divergence.
- For attachments, treat `sha256`, `byte_size`, and `media_type` as one content-coupled file unit. Hybrid merge should not let those fields drift apart from each other.
- Sprint notes and architecture docs should use repo-relative or inline code paths, not local absolute filesystem links. Open-source docs need to survive outside one machine.
- In this Codex desktop environment, targeted `./node_modules/.bin/vitest run src/lib/attachments.test.ts src/lib/import-resolutions.test.ts src/lib/i18n.test.ts` again produced no output until manual termination. Clean up the stuck process and defer to CI or a normal terminal for the authoritative frontend result when that pattern recurs.

## Sprint 29 Import Conflict Bulk Actions

- Group-level resolution helpers must be strategy-aware. Attachment-only hybrid bulk actions should silently skip ineligible conflicts instead of populating selections the backend will reject later.
- If grouped import-review UI grows richer than the per-conflict controls, keep the backend contract unchanged and derive the richer behavior in helper modules that still emit explicit per-conflict selections.
- Post-merge `main` GitHub Actions metadata can appear stalled with an unchanged `updatedAt` timestamp for several minutes before it catches up again. Treat a seemingly frozen `main` run as an external-state exception only after the PR checks are green and the stale timestamp is explicit in the sprint notes.

## Sprint 30 Unresolved-First Import Review

- Review-queue filtering should be derived from the same `importResolutionSelections` map that builds the retry payload. Do not create a second source of truth for which conflicts are considered resolved in the UI.
- Group summaries need both visible and total counts once unresolved-only mode exists. A single `count` field stops being enough the moment fully selected groups can disappear from the active queue.
- If a sprint starts after merge but before the matching post-merge `main` Rust job clears, record the exact stale run metadata in sprint notes. That keeps the exception auditable instead of turning "CI looked weird" into an untraceable habit.

## Sprint 31 Import Selection Reset

- Once unresolved-only mode exists, clearing selections becomes a first-class review action. Users need to make one conflict, one reason group, or the whole queue unresolved again without discarding the report.
- Keep reset behavior in the same helper module that applies grouped selections. That preserves one source of truth for the explicit per-conflict payload and avoids accidental backend contract drift.
- On this machine, a full `git checkout` between verified mainline commits can still stall even when the diff is only the prior sprint's file set. If the target commit is already local, checking out only the known changed files and then moving `HEAD` onto the pre-created branch is a workable fallback.

## Sprint 32 Selected-Only Import Review

- If import review offers multiple queue views, derive every view from the same `importResolutionSelections` map and grouped conflict metadata. A selected-only audit queue should not introduce its own temporary selection state.
- Selected-only review is useful only if group context survives the filter. Keep showing visible-versus-total counts so reviewers can audit the retry payload without losing the original scope of each reason group.
- Selected-only review must not expose reason-level bulk apply actions unless those actions are scoped to the visible selected subset. Otherwise an audit view can accidentally select hidden unresolved conflicts in the same reason group.
- When a local `git fetch` hangs but the prior sprint branch tree is proven identical to the merged `main` tree, it is reasonable to branch from that verified tree and document the exception explicitly instead of blocking the sprint on transport state.

## Sprint 33 Import Selection Audit Summary

- Import audit summaries must be derived from the same `importResolutionSelections` map and `buildImportConflictResolutions(...)` helper that drive the backend retry payload. A second summary-only state model would drift quickly and make the audit view untrustworthy.
- A fixed strategy audit order makes selected review easier to scan across large conflict sets. The stable order here is `keep_local`, `keep_local_file`, `use_incoming_file`, then `use_incoming`.
- When the primary checkout's Git metadata is damaged but the working tree content is still readable, continue sprint execution from a healthy temp clone and document the exception instead of forcing risky in-place `.git` repair.
- `svelte-check` and `vite build` still surface the pre-existing self-closing `<iframe />` warnings in `src/App.svelte`. Treat them as repo baseline warnings unless a sprint is explicitly cleaning up that markup.

## Sprint 34 Import Review Focus Filters

- Focus-filter option counts should be derived from the current visibility queue before the focus filters are applied. If the counts are derived from the already-filtered subset, the controls stop explaining what is still available and can strand the reviewer in a zero-result view.
- Once focus filters exist, reason-level bulk actions must operate on the current focus-filtered reason slice instead of the raw full reason bucket. Reusing full-bucket actions underneath a filtered view silently mutates hidden conflicts and breaks review trust.
- A zero-result focus-filter state is not the same as an unresolved-only or selected-only empty queue. Keep a distinct empty-state message and a direct focus-filter reset action so maintainers can recover without changing the underlying reviewed selection set.
- Attachment capability filters should stay tied to affordances the shell already exposes from the reviewed conflict payload, such as local actions, incoming actions, compare, and hybrid eligibility. Do not invent new backend summary fields just to support queue filtering.

## Sprint 35 Import Review Handoff Export

- Handoff export should stay derived from the same `importResolutionSelections` map and `buildImportConflictResolutions(...)` helper that drive the backend retry payload. Exporting from the currently visible filtered queue would create a second source of truth and make the artifact untrustworthy.
- For maintainer handoff, a narrow JSON contract is enough: project identity, summary counts, stable strategy summary, and the exact selected per-conflict resolutions with versions and change-log IDs. Do not widen the artifact into preview blobs, full field diffs, or generic bundle metadata just for convenience.
- On this repo, the authoritative local lint path is still the script-backed `eslint src/lib ...` command that intentionally excludes `src/App.svelte`. Direct ad hoc ESLint runs against `src/App.svelte` currently trip baseline `svelte/require-each-key` findings that are outside Sprint 35 scope, while `svelte-check` remains the meaningful validation signal for the touched Svelte surface.

## Sprint 36 Maintainer-Verified Notarized macOS Release

- The first notarized release preflight should be run against the actual merged `main` code, not only against a local sprint branch name. GitHub workflow dispatch will reject a ref that exists only locally.
- On GitHub-hosted Windows runners, launching `node_modules/.bin/tauri.cmd` through `spawnSync(...)` without `shell: true` fails immediately and can look like a silent `exit 1` if the release helper ignores `result.error`.
- Tauri Windows bundles need a committed `src-tauri/icons/icon.ico`. PNG bundle icons alone are not enough; the Windows resource step inside `tauri-build` fails late with ``icons/icon.ico` not found` once the build finally reaches the real bundle path.
- After the Windows launcher and icon asset fixes were in place, the Sprint 36 branch release preflight succeeded on Linux plus both Windows variants. The remaining failure was the expected external macOS credential gate, not another repo-side release bug.
- The current external blocker for a real notarized macOS release is missing Apple signing material, starting with `APPLE_CERTIFICATE`. The repo can and should fail fast on that contract, but the sprint cannot reach a successful notarized artifact until those secrets exist.

## Sprint 37 Release Rehearsal and Recovery Hardening

- One corrected release file is not enough for recovery. If a variant artifact changes, restage that variant so the corrected bundle files and the corrected per-variant `release-manifest.json` move together before rebuilding `release-publish/`.
- The workflow publish path and the maintainer recovery path should share the same repo-owned script. If release upload, `latest.json` generation, and publish-directory verification live in different ad hoc shell steps, the recovery drill drifts almost immediately.
- Interrupted draft-release uploads are safest to recover by rerunning the verified upload pass with `--skip-collect true --skip-updater-manifest true --publish true`. That keeps the already-reviewed asset set stable while relying on `gh release upload --clobber` for idempotent replacement.

## Sprint 38 Attachment Preview Depth and Fallback Diagnostics

- Preview diagnostics should stay backend-authored with a small stable reason-code set, and the shell should map those reasons through one shared helper. Leaving reason handling inline in multiple surfaces makes new backend reasons silently collapse to generic copy.
- Broaden text-like preview coverage with explicit allowlists, not loose heuristics. Some short extensions are ambiguous across text and binary/media ecosystems, so the safer rule is "small reviewed list" rather than "anything that looks source-like."
- When expanding source-style preview coverage, test the plain extension as well as the JSX/TSX-style variants. It is easy to prove the broad idea with `.tsx` while still leaving ordinary `.ts` attachments outside the real app path.
- A healthy clone still needs a frozen dependency install before `./scripts/verify-local.sh` can run, because the validation script now targets local `node_modules/.bin` tools directly.

## Sprint 39 Import Review Accessibility and Keyboard Flow

- When queue modes intentionally remove rows after a selection or clear action, retain keyboard continuity from the current visible queue order instead of inventing a hidden review cursor. The fallback should stay derived from `importConflictGroups` and the current explicit selection map.
- In selected-only audit flows, a generic "primary action" fallback is unsafe because it can land on a destructive overwrite button such as `Keep local`. Prefer the next row's already-selected action and clear control before falling back to unresolved-mode controls.
- Import-review accessibility state should be computed from existing shell state only. Progress announcements, empty-state messaging, and focus-filter status do not need a second temporary review model if the current counts, mode, and filters are already available.
- Do not advertise radio semantics unless the keyboard model actually behaves like radios. If a segmented control is still just independent buttons, use grouped pressed-toggle semantics or implement the full arrow-key/roving-tabindex radio pattern.
- Separate temp worktrees can reuse the healthy clone's frontend dependencies by symlinking `node_modules` into the new worktree. That is faster and less error-prone than reinstalling when the repo's local validation and formatting paths already assume `node_modules/.bin`.

## Sprint 40 Import and Transfer Fixture Library

- Public transfer fixtures are easier to maintain as generated artifacts in ignored `artifacts/` output than as checked-in opaque SQLite and ZIP blobs. Keep the generator, scenario metadata, and smoke command under version control; keep the binary outputs disposable.
- A workspace fixture is not self-contained unless its sibling `.attachments` directory travels with the `.sqlite` file. Any docs or smoke helpers that copy fixture workspaces need to move both paths together.
- When a merged sprint's equivalent PR already passed `Tauri Smoke`, and the matching post-merge `main` run has `Frontend` plus `Rust` green, it is acceptable to start the next sprint while the duplicate post-merge `Tauri Smoke` is still running, but only if the exact run ID and exception are recorded in the sprint note.

## Sprint 41 Release Evidence Ledger and Rollback Drill

- Release evidence should be generated from the same verified `release-downloads/` and `release-publish/` trees that feed publication. If the ledger is assembled from separate notes or ad hoc shell output, it will drift from the actual release payload.
- Keep rollback drill pointers machine-readable and close to the publish artifacts. Writing `release-publish/release-evidence-ledger.json` alongside `release-index.json` and optional `latest.json` makes handoff and recovery materially easier than burying the same information only in prose docs.
- Supporting evidence can be optional without becoming vague. For Sprint 41, transfer-fixture evidence is recorded as either a real catalog pointer or an explicit regenerate-command list, so the ledger still tells the next maintainer how to recreate the missing proof.

## Sprint 42 Scale and Performance Gates

- Keep performance claims fixture-driven and machine-readable. A reusable report with explicit thresholds is more valuable than one maintainer's benchmark notes or screenshots.
- Performance gates should stay out of the baseline `./scripts/verify-local.sh` path until they are proven cheap enough for routine closeout. Heavy evidence gates belong in explicit maintainer commands first.
- Attachment preview performance checks should reuse the existing bounded preview path instead of widening preview rules just to make a benchmark look better.
- Be precise about what is being measured. The Sprint 42 harness currently proves backend-owned workspace, import-conflict, preview, and export paths; it does not claim to measure full renderer paint or interaction smoothness.
- If local disk pressure makes Cargo rebuilds fail during performance-gate or verifier runs, rerun with a reused `CARGO_TARGET_DIR` instead of treating the harness as broken. On this machine the package script passed cleanly once it reused the populated Sprint 42 target directory.
- GitHub Actions can fail a job before any step starts for account-level billing or spending-limit reasons. When that happens, record the exact workflow run ID, check-run ID, and annotation text in the sprint note before treating the blocked job as an external-state merge exception.

## Sprint 43 Open-Source Maintainer Handoff Pack

- A maintainer handoff pack should route to the existing source-of-truth docs, not duplicate them. Its value is explicit entrypoints, sequencing, and scope boundaries for a fresh maintainer.
- Issue triage guidance is more durable when it is symptom-first: start from the narrowest repo-owned command or fixture, collect the minimum reproducible evidence, and stop once the problem is routed.
- Once the active sprint changes, update the README and roadmap status markers in the same branch as the new handoff docs. Stale "active sprint" copy makes the repo look contradictory even when the underlying work is coherent.

## Sprint 44 Safe Support Bundle and Diagnostics

- Support-bundle settings must be whitelist-based, not blacklist-based. `app_lock.pin_hash` already lives inside the generic `app_settings` table, so "just serialize settings" leaks exactly the kind of local secret this artifact is supposed to avoid.
- Repo-owned support evidence is more useful as relative pointers plus compact facts, sizes, and checksums than as copied artifact payloads. That keeps the bundle small, deterministic, and safe to attach to a public issue.
- Missing or unparseable repo evidence should become explicit warning diagnostics in the bundle. Silent omission makes support artifacts look clean when they are actually incomplete.
- Keep the support bundle separate from backup and `.900proj` semantics. It is a diagnostic export, not a portable data transfer artifact, and it should remain backend-owned and non-importable.
- When GitHub Actions jobs fail before any steps run and `gh run view --log-failed` returns no logs, inspect the check-run annotations directly. GitHub may surface account-level billing or spending-limit blockers there even though the run log is empty.

## Sprint 45 Workspace Integrity Audit and Repair Drill

- Integrity audit is most useful when it reports grouped findings, not a raw SQL dump. Maintainers need stable codes, blocking versus repairable classification, and small evidence samples before they need every row.
- Keep explicit repair power narrower than audit visibility. For Sprint 45, orphaned attachment blobs are deterministic to prune; task, dependency, timer, and live-row corruption are not.
- Orphaned blob cleanup should be rechecked immediately by rerunning the same audit. A repair action without a same-surface verification path just turns invisible state changes into a new support problem.
- When GitHub Actions jobs fail immediately again during post-polish work, compare the run against Sprint 44 before assuming a regression. The empty-log failure pattern matched the same repository billing or spending-limit blocker on Sprint 45 PR checks.

## Sprint 46 Schema Evolution and Compatibility Matrix

- Compatibility evidence should come from real generated historical fixtures, not from lowering `PRAGMA user_version` on a current-schema database and pretending migrations were exercised.
- Forward-load support and downgrade support are different contracts. The compatibility matrix should state explicitly which older workspaces and bundles the current build can still read without implying that older builds can read new outputs.
- When a legacy local-only table shape cannot be migrated safely, fail with an explicit expected-unsupported error instead of silently dropping rows inside a destructive migration.

## Sprint 47 Capability and Secret-Boundary Regression Pack

- Trust-boundary docs should point to one repo-owned command that emits machine-readable evidence, not just prose promises. For Sprint 47 that means `npm run release:boundary` plus the JSON report it prints to stdout.
- Capability baselines drift when they are described from only one file. Keep the maintained contract grounded in capability JSON, `tauri.conf.json`, runtime plugin init, and dependency surface together so stale wording like "`core:default` only" gets corrected immediately.
- Boundary-pack validation should document the narrow path and the broader path together: focused command test, release-script suite coverage, and baseline verifier coverage. Otherwise maintainers rerun the wrong command and conclude the boundary is untested.
- Once Sprint 47 lands, the next continuity boundary is Sprint 48's maintainer rotation drill and ops kit. Update README, handoff, and roadmap pointers in the same branch so the active lane and the next lane do not contradict each other.
- Secret-boundary checks need to cover publication tokens and child-process materialization paths, not just the obvious signing keys. Otherwise a verifier can pass while `GH_TOKEN` or raw `APPLE_API_KEY_CONTENT` still leaks further than intended.
- When `verify-local` or a fresh Cargo path fail with `ENOSPC`, separate the product verdict from the machine-state verdict. Capture the exact commands that still passed, note any pre-existing warnings that surfaced before disk exhaustion, and do not rewrite sprint notes as though the full baseline passed locally.

## Sprint 48 Maintainer Rotation Drill and Ops Kit

- A maintainer continuity sprint needs one repo-owned route checker, not just more navigation prose. For Sprint 48 that means `npm run maintainer:rotation:drill` plus docs that point at the same command surface.
- The drill should validate the routing surface even when generated artifacts are absent. Report artifact availability as evidence, but do not fail the drill merely because a clean clone has not produced `release-publish/` or `artifacts/performance-gates/` yet.
- The last committed sprint in a lane should refresh the roadmap and README status in the same branch. Otherwise the repo still claims the previous sprint is active after the lane has already moved.

## Sprint 49 Issue Reproduction Kits

- Support-bundle-derived issue kits must use a hard allowlist of repo-owned evidence paths. Do not trust arbitrary bundle pointers or widen the shell into a generic file-packaging tool for convenience.
- Issue-ready public-safe artifacts should record copied, missing, and mismatched evidence explicitly, and they should never leak absolute local paths into the generated JSON or Markdown outputs.
- When a candidate sprint becomes active, update the README, roadmap files, handoff pack, ops kit, issue template, and sprint note in the same branch so contributors are not left with contradictory maintainer guidance.
- If PR CI is blocked before jobs even start, capture the exact run ID and the GitHub annotation in the sprint note before merging. For Sprint 49, run `28640644452` failed because account payments or spending limits blocked both `Frontend` and `Rust`, which is an external-state exception rather than a repo regression.

## Sprint 50 Release Witness and Provenance Pack

- Release witness packs should treat `release-evidence-ledger.json` as the root contract and derive everything else from repo-owned files or an explicit supplied GitHub snapshot. Do not add live network fetches or secret-bearing environment capture just to make the witness feel more complete.
- Witness output must never live inside `release-publish/`. Recovery evidence and publish assets are different responsibilities, and mixing them invites self-overwrite and stale provenance.
- When a maintainer-facing artifact can be rerun into the same directory, add a regression test for stale optional evidence removal, not just for the happy path. The failure mode is usually a narrower rerun that silently leaves broader prior evidence behind.
- When adding a new maintainer command, update the maintainer routing docs and the repo-owned rotation drill in the same sprint so open-source takeover paths do not lag the actual command surface.
- Repeated `./scripts/verify-local.sh` runs can leave multi-gigabyte `900project-verify-*` Cargo target dirs under `${TMPDIR}`. If a later sprint suddenly cannot write `.git/index.lock` or link Rust crates, check those temp targets and clean them with `cargo clean --manifest-path src-tauri/Cargo.toml --target-dir <path>` before treating the failure as a repo regression.

## Sprint 51 Recovery and Durability Drill

- Workspace backup in this repo is a SQLite durability path, not a full attachment-store snapshot. Recovery drills should validate backup on attachment-free workspace state and prove attachment durability through `.900proj` import plus integrity-audit evidence instead of pretending the backup alone preserved blobs.
- Recovery classification is easier to keep reviewable when one machine-readable report records step-level status, artifact paths, and the top-level outcome together. Maintainers should not have to infer "recoverable" versus "blocked" from a prose-only note.
- Keep repair composition narrower than recovery visibility. Sprint 51 can surface recoverable, blocked, and manual-intervention cases in one drill, but it still must not widen beyond `prune_orphan_attachment_blobs` just to make more scenarios look self-healing.
- When GitHub Actions jobs fail in about three seconds with no runner, no steps, and no logs, fetch the check-run annotations directly. For Sprint 51, both failed jobs only exposed the real cause through `gh api repos/<repo>/check-runs/<id>/annotations`: the run was billing-blocked before any job started.

## Sprint 52 Community Contributor Starter Kit

- A contributor-facing lane needs one machine-readable checker for the public-safe command and guardrail surface, not just new prose. For Sprint 52 that means `npm run contributor:starter:check` plus focused Node coverage that exercises the current repo docs.
- If a new contributor contract is part of the active lane, update the baseline verifier, local-validation docs, maintainer handoff docs, and roadmap status in the same branch. Otherwise the repo claims a contributor-safe path exists while the normal closeout surface still misses it.
- When the committed lane is closing, make the next candidate wave explicit in the same branch. Future maintainers should inherit an ordered Sprint 53 through Sprint 56 plan instead of a vague "more post-polish work later" note.
- If a checker claims to own a documented command surface, enforce the exact manifest command strings, not just the script names. Otherwise a renamed or drifted npm entrypoint can stay green while the docs quietly become wrong.

## Sprint 53 Evidence Freshness Guard

- When maintainer tooling starts spanning docs, scripts, and generated evidence paths, add one repo-owned drift checker instead of relying on manual review. For Sprint 53 that means `npm run maintainer:evidence:freshness` plus focused Node coverage against the live repo texts.
- A maintainer evidence checker is more durable when it reuses script-owned constants and implementation-side source tokens for artifact names, rather than creating a second doc-only copy of the same filenames.
- Active-sprint status in `README.md`, roadmap docs, and the sprint note is part of the maintainer contract once community takeover is a goal. Let those references drift-fail in the same checker instead of treating them as optional prose cleanup.

## Sprint 54 Recovery Incident Fixture Pack

- Once the recovery drill becomes the maintained source of truth, any public-safe replay pack should derive from the drill report plus the scenario roots it already emitted. Do not create a second synthetic recovery classifier just to package the incidents.
- Recovery incident packs should stay provenance-first and narrow. Copy the minimum machine-readable metadata needed to replay or explain a case, and point back to the owning drill artifacts instead of copying whole workspaces or widening filesystem authority.
- When a new maintainer command lands, update the rotation drill, handoff docs, ops kit, local-validation notes, and active-sprint continuity docs in the same sprint. A new command that is missing from those surfaces is effectively undocumented for open-source takeover.

## Sprint 55 Contributor Validation Sandbox

- When a contributor lane matures past broad orientation, split it into two layers: one starter guide for boundaries and one exact validation sandbox for the smallest useful proof commands. That keeps first-time contributors from confusing "where do I start?" with "what exact commands prove this change?".
- If a contributor-safe validation lane depends on maintainer-generated evidence such as recovery replay packs, guard that lane in both contributor-owned and maintainer-owned checkers. Otherwise the route can drift silently even though every individual command still exists.
- Public-safe path scrubbing must include Windows UNC paths and single-rooted Windows paths, not just POSIX and drive-letter forms. If a replay or handoff artifact rejects absolute local paths, test all maintained platform shapes explicitly.

## Sprint 56 Durability Stewardship Guide

- Portable-state durability and local machine troubleshooting need separate maintained routes. If backup rotation, `.900proj` retention, disk pressure, and stalled toolchains all land in one bucket, maintainers start misclassifying one-machine environment problems as product durability regressions.
- Durable rotation guidance is only reviewable when it stays evidence-backed. Keep the current known-good workspace backup and the matching `.900proj` bundle together until newer compatibility, recovery-drill, and integrity-audit evidence proves the replacement set.
- Public-safe troubleshooting artifacts are not backups. Support bundles, issue kits, and recovery incident packs should keep only the narrow copied evidence needed for a report and must not accumulate live workspace databases, attachment blobs, or retained `.900proj` bundles by convenience.

## Sprint 57 Validation Profiles and Evidence Receipts

- Validation profiles should have one shared machine-readable owner. The contributor sandbox docs already required `npm run contributor:validation:sandbox` ahead of fixture refresh and evidence rerun, while the previous script-owned profile list had drifted and omitted that command from two profiles.
- A validation receipt must stay declarative. Record the reviewed profile, repo-owned proof surfaces, and selected environment caveat IDs, but do not imply that the receipt generator executed the validation commands itself.
- Environment caveats are part of the maintained contract once reviewer handoff depends on them. If a caveat matters often enough to show up in sprint notes, add it to the repo-owned caveat catalog and docs instead of leaving the next maintainer to restate it from memory.
- If a closeout caveat matters on the merge path, cover the exact CLI handoff route in docs and tests instead of only proving the lower-level receipt builder. Otherwise the caveat looks documented but the closeout path is still unproven.
- Keep `docs/process/local-validation.md` as the canonical merge-closeout checklist, and add new sprint-specific gates there as soon as they become required for branch closeout.
- When the next continuation wave is already known, name the exact artifact families and packaging boundaries before starting the next sprint. Status-only roadmap markers leave too much room for the next maintainer to widen scope by guesswork.

## Sprint 58 Fixture Provenance Ledger

- Public-safe artifact ownership must live in one shared catalog, not in repeated prose lists across ops docs. For Sprint 58 that means `scripts/fixture-provenance-families.js` is the maintained source and later dossier or handoff tooling should reuse it instead of forking another ownership map.
- Missing maintainer artifacts are useful evidence too. The provenance ledger should report `available: false` for absent fixture or release outputs instead of failing or silently inferring those files from private machine state.
- When a new maintainer route becomes the active continuation lane, update the drift checker in the same sprint. Leaving `README.md`, roadmap status, rotation docs, and guard scripts on the previous sprint wording makes the repo look internally inconsistent even if the new command exists.
- The desktop checkout can still be an unreliable source of truth when it drifts into staged mass deletions or duplicate untracked files. For continuity work on this repo, confirm `git status --short --branch` early and switch back to the healthy temp clone before editing or validating if the desktop tree is obviously broken.

## Sprint 59 Public Review Dossier Pack

- Cross-surface reviewer handoff stays reviewable when the dossier is a composition layer over existing proof artifacts, not a second execution path. Reuse the validation receipt, provenance ledger, issue kit, and repo-owned evidence contracts instead of inventing a new source of truth.
- Public-safe review packs still need git metadata to be optional. If the pack or its tests run against a temp fixture root that is not a git repository, suppress git stderr noise and fall back to `null` branch or commit metadata instead of polluting command output.
- Copied repo-owned evidence is easier to audit when the pack records both the copied dossier path and the linked `source_workspace_relative_path`. That keeps copied-versus-linked provenance explicit without trusting arbitrary filesystem roots.
- When the final continuation sprint changes the active lane, update the roadmap set, maintainer routers, and drift guard in the same branch. Otherwise the repo looks like it still has queued work after the committed continuation plan already closed.

## Sprint 60 Post-Polish Lane Reset

- When a continuation sprint merges, advance `README.md`, the roadmap docs, maintainer continuity docs, and the evidence-freshness guard in the very next slice. Otherwise the repo keeps advertising the merged sprint as active even though `main` already moved on.
- Centralize active-sprint note paths and continuation-status phrases in `scripts/maintainers/evidence-freshness.js` once the repo starts relying on status drift checks. Future additional-scope lanes should update one maintained token block instead of hunting hard-coded sprint numbers across the checker.

## Sprint 61 Maintainer-Surface Frontend Regression Coverage

- Maintainer-facing Svelte flows are easier to keep reviewable when path-derivation, validation, and formatting rules move into a small pure helper module first. Test the helper contract directly instead of trying to cover every transfer-panel branch through full-component integration.
- Additional-scope roadmap wording must follow the surface that actually exists. If issue-kit or review-dossier handoff remains script-owned, do not describe a frontend-coverage sprint as if it added or validated new in-app UI for those flows.

## Sprint 62 macOS Release Variant Expansion

- Release-variant expansion is safer when `RELEASE_VARIANTS`, staged fixture generation, publish verification, and witness-pack expectations all derive from the same variant catalog. If one layer still hard-codes the old variant count, the regression usually shows up first in evidence-pack tests rather than the build helper itself.
- `latest.json` generation must iterate every maintained updater signature pair, not assume one updater artifact per platform family. As soon as macOS has both Apple Silicon and Intel lanes, collapsing Darwin into a single pair silently drops one valid updater target.
- When post-polish CI fails in a few seconds with empty step lists and the billing annotation, record the run ID and check-run IDs in the active sprint note before merging. That keeps the branch history truthful and avoids treating a runner-never-started failure as evidence of a repo regression.

## Sprint 63 Work Calendars And Capacity Profiles

- Schedule assumptions belong in portable first-class tables, not in report defaults or UI-only state. If utilization, calendar highlighting, and report export all depend on the same working-day rules, persist that contract once and carry it through bundle export/import.
- Singular per-project schedule state and per-member overrides are safer with deterministic IDs. `project-calendar:<project-id>` and `project-capacity:<project-id>:<member-id>` keep bundle merge and future sync from treating natural-key updates as unrelated records.
- Utilization reports need to explain the capacity basis even when tracked time is absent. Keep zero-tracked capacity overrides in the report output so reviewers can see which member rules were modeled, not just who logged time.
- When a new portable schedule model lands, update the roadmap and drift checker in the same sprint. Otherwise the repo keeps advertising the old fixed-capacity reporting assumptions after the data contract has already changed.
- When a Svelte helper gains a new persisted input, update both the reactive recomputation path and the initial model construction. Sprint 63 initially wired the work calendar into the reactive `calendarModel` rebuild but left the first `buildCalendarMonth(...)` call on the old `null` path, which made the reviewer catch a real first-render contract drift.

## Sprint 64 Budget Actuals And Expense Tracking

- Planned, funded, actual, and variance values should travel as one shared budget snapshot. If report, CSV, PDF, or share formatting recomputes one of those fields independently, drift shows up first in maintainer handoff artifacts rather than CRUD screens.
- Portable expense data needs the same change-log and bundle discipline as the original budget-planning tables. Treat expense entries as first-class project records so import, conflict review, and compatibility tooling do not become budget-only exceptions later.
- Import upsert paths must reuse the same field validation as local create flows. If bundle replay can bypass ISO-date, non-negative-amount, or same-project-category checks, the first visible failure often shows up in report rendering instead of at import time.
- Donor-linked actuals should be derived from live allocation-backed donor names, not from any non-empty donor string. Free-text donor labels can remain on expense rows, but unmatched names must stay in the unlinked total so donor variance math is honest.
- Portable delete semantics need tombstones in both payload rows and the exported change-log slice. If bundle export rebuilds its entity ID set from live rows only, delete operations disappear from the portable history even though the local delete path looks correct.
- When a schema version advances, update every compatibility fixture branch and downgrade rule in the same sprint. Leaving one fixture path on the old latest-version assumption is an easy way to hide schema drift until bundle or workspace matrix checks hit the missing branch.

## Sprint 65 Pointer Drag/Drop And Dependency Visuals

- Pointer board reorder needs the full project task order even when the user is looking at one filtered slice. If search or assignee filters hide tasks, disable pointer drag rather than pretending a visible-only lane is safe to persist as global order.
- Visual dependency cues should be derived from the existing dependency type, lag, and critical-path facts instead of introducing a second storage or API contract. If the helper can emit the render metadata, the shell and later PDF work can share the same semantics.
- App-level Svelte component tests in Vitest need the `browser` resolve condition so the public `mount(...)` API comes from the client runtime instead of the server entry. If jsdom tests start failing with `mount(...) is not available on the server`, check `vitest.config.ts` before touching application code.
- jsdom does not implement browser hit-testing for `document.elementFromPoint`. Pointer-drop component tests should stub that method explicitly and keep the production pointer lifecycle unchanged.
- If dependency visuals distinguish `start_to_start`, `finish_to_finish`, or `start_to_finish`, the line geometry has to change with the label and dash pattern. Metadata-only differentiation is misleading and will break later print/export work.
- Pointer drag on shared desktop/mobile surfaces needs both `touch-action: none` on the handle and explicit `pointercancel` cleanup. A `pointerup`-only lifecycle is not enough once touch scrolling or gesture interruption is possible.
- Gantt dependency edit controls should be sourced from the full ordered task set, not only the currently filtered visible slice. Otherwise selecting a dependency and then applying a task filter can blank one endpoint out of the form even though the selected dependency still exists.
- On a nearly full macOS disk, fresh Rust verifier target dirs under `/var/folders/.../T` can fail with `No space left on device` and mimic a repo regression. Check `df -h`, clean stale temp verifier targets, and reuse a previously successful `CARGO_TARGET_DIR` before debugging code that did not touch Rust.

## Sprint 66 Print-Ready PDF Layout System

- Keep report-only and full-project PDF export on one backend layout engine. If `export_project_pdf` and `report_project_pdf_export` diverge into separate renderers again, pagination, theme, and validation drift becomes inevitable.
- Derive printed task lists, boards, and timelines from the same persisted task, dependency, milestone, and report contracts the app already owns. Do not treat frontend view helpers or WebView capture as the source of truth for printable state.
- A presentation-ready PDF contract still needs explicit limitations. If the renderer uses built-in PDF base fonts instead of an embedded multilingual font set, document that clearly in the architecture and sprint note rather than quietly implying arbitrary non-Latin text coverage.
- Base-font PDF output needs an explicit text-normalization strategy, not just careful English copy. Normalize emitted strings to an ASCII-safe fallback in the renderer so generated PDFs remain valid even when user-entered text includes unsupported glyphs.
- Timeline export should follow the live Gantt scheduling contract exactly for partial date data. Due-date-only tasks still count as scheduled, and milestone-only projects still need timeline pages instead of falling through pagination assumptions.

## Sprint 67 Final Closeout

- When the final product slice is already merged, treat the repo status surface as its own closeout sprint. `README.md`, the roadmap set, maintainer continuity docs, local validation notes, and the drift guard should move to the no-active-continuation state together or not at all.
- Keep the final closeout wording centralized in `scripts/maintainers/evidence-freshness.js`. If maintainers have to hunt hard-coded sprint numbers across docs and tests after the lane is complete, the status contract will drift again.
- Docs-only closeout work still needs its own focused validation path. `git ls-files --error-unmatch docs/sprints/sprint-67-final-closeout.md`, `node --test scripts/maintainers/evidence-freshness.test.js`, `npm run maintainer:evidence:freshness`, and `git diff --check` are the narrow source of truth for this lane, not the broader product verifier.

## Sprint 68 Temp Artifact Hygiene

- Repo temp cleanup should stay prefix-bounded and repo-owned. A maintainer route that only touches immediate `900project-*` entries under the known temp roots is safer than turning one sprint into a generic machine-cache cleaner.
- `./scripts/verify-local.sh` should auto-clean only the Cargo target directory it created itself. If a maintainer explicitly supplies `CARGO_TARGET_DIR`, keep that directory intact by default so deliberate reuse and follow-up inspection still work.
- Temp cleanup should protect the current `CARGO_TARGET_DIR` and skip very recent entries by default. That keeps the cleanup route useful for stale verifier buildup without racing an active or intentionally retained Rust target directory.

## Sprint 69 Repo Artifact Hygiene

- Repo-local generated artifact cleanup should stay on fixed, reviewed paths. `artifacts/`, release output folders, and known repo-root test temp prefixes are fair game; `.900project/`, `workspace-data/`, and source directories are not.
- Cleanup commands should retain tracked content even when it appears under a managed root. If Git still tracks something in a cleanup path, treat that as an ownership or ignore-policy problem before deleting anything.
- Release rehearsal and reviewer-handoff outputs should be ignored by default when they are generated artifacts, not source-of-truth files. That keeps repo status readable without weakening the evidence or documentation contract.
- Fresh-clone verification needs a repo-owned pnpm build-approval policy, not an untracked local placeholder. Commit the reviewed `allowBuilds.esbuild: true` decision so `pnpm install --frozen-lockfile` and `./scripts/verify-local.sh` stay reproducible for new maintainers.
- Temp-artifact CLI tests should not assume the shared temp roots are otherwise empty. When the command intentionally scans override roots plus the known system temp roots, assert the fixture artifact is present instead of hard-coding a global discovered-count of one.

## Sprint 70 Iframe Warning Cleanup

- If a warning baseline is simple invalid markup, fix the markup and retire the warning instead of preserving it as maintainer noise. The attachment-preview `iframe` warnings were a repo-state issue, not an acceptable long-term verifier caveat.
- Once a long-lived verifier warning is intentionally removed, treat its reappearance as a regression. Do not keep carrying "known warning state" language forward in current-status docs after the baseline is clean again.

## Sprint 71 Duplicate Copy Hygiene

- Untracked duplicate-copy files that shadow tracked repo content should be treated as a validation failure, not as harmless local clutter. If `./scripts/verify-local.sh` passes while stale `* 2.*` or `* 3.*` files remain, the verifier is missing a real repo-state guard.
- Cleanup should stay review-first. Delete identical duplicate copies freely from the repo-owned command, but require an explicit reviewed opt-in before deleting divergent copies that may preserve stale but unique content.

## Sprint 72 Public Release Foundations

- Release workflow script names need executable drift coverage. A workflow typo such as `scripts/release/publish-release-assets.js` can survive docs review when the actual repo entrypoint is `scripts/release/release-publish-assets.js`; keep workflow `node scripts/...` references inside the release boundary regression pack.
- Normalize equivalent workflow script spellings before checking them. `node ./scripts/...` and `node scripts/...` should both be treated as repo script references so a leading `./` cannot bypass missing-script detection.
- Public support and security docs should route contributors away from private workspace data, attachment blobs, secrets, local absolute paths, and exploit details in public issues. That guidance belongs in root metadata, contributor docs, and issue templates before the repo is opened broadly.

## Sprint 73 UI Release Polish

- Public release chrome should not expose stale sprint labels. If broader translation cleanup is outside the sprint scope, keep shell-level release copy generic instead of widening a polish sprint into an i18n rewrite.
- Stale sprint copy can hide in non-default locales after English cleanup. Search the full locale pack for `Sprint` and inspect whether each hit is internal release-process copy or legitimate user-facing project terminology.
- Most shell polish in this repo belongs in shared CSS primitives first: control height, radius, wrapping, focus, disabled states, and scroll containment move more surfaces safely than one-off markup edits.
- Dense project-management surfaces can stay operational on narrow screens if Kanban, Gantt, calendar, preview, and conflict-review regions own their overflow. Page-level horizontal overflow is the release-polish regression to avoid.
- Public contributors will open the Vite shell even though the product runs in Tauri. Keep the missing-runtime error friendly and explicit so local dev preview does not look like a broken release.

## Sprint 74 Release Candidate Gate

- A release-candidate gate should distinguish product readiness failures from maintainer-controlled publication actions. Private repo visibility before the first public tag is an `action_required` dry-run state, not a script permission to change visibility.
- Tag preflights need injection seams for command runners. Local and remote tag existence are release-critical, but tests should prove those paths without touching the real network or mutating the real checkout.
- Network-free local release-candidate dry runs should inject known private visibility and disable only the remote tag lookup; final pre-tag approval must run the default remote/public checks before any tag is created or pushed.
- Keep first-public-release commands explicit in docs: make repository visibility public, create tags, and push tags only after maintainer approval.

## Sprint 75 First-Screen Release Badge

- Release identity has to be visible in the same first-viewport workflow users actually see. A version label in the open-workspace status shell is not enough when the pre-open create/open screen is the first public-release impression.
- Keep pre-tag polish tied to existing operational chrome. A compact brand row badge preserves the dense create/open workspace flow better than adding a landing-page hero or new marketing copy.
- Closed-workspace component coverage should assert both the visible version badge and the absence of workspace-data loading so first-screen identity fixes do not accidentally widen app initialization behavior.

## Sprint 76 Public README And Impact Positioning

- A public README should orient users before maintainers. Keep product purpose, audience, operating model, release status, and first-run instructions above implementation history and internal status contracts.
- Repository metadata is part of the public documentation surface. Keep the GitHub About description, homepage, topics, package metadata, and root README aligned so discovery does not depend on one page alone.
- If a drift checker forces internal sprint prose into the root README, update the checker to protect stable public claims instead of preserving the wrong document shape.
- Be explicit when a source tag exists without a GitHub Release or installable assets. A public version number should not imply a download path that the repository does not actually provide.

## Sprint 77 Audit Remediation

- Authorization checks must cover the whole sensitive operation. A check-then-act `is_locked()` call is not a lock boundary when another thread can lock or replace the workspace before the database or preview action returns.
- Portable imports need both resource limits and semantic limits. Bound the ZIP before parser allocation, then validate exact inventory, project ownership, domain values, history identity, versions, timestamps, target collisions, and blob publication before commit.
- Export consistency matters as much as import validation. Build portable payloads from one SQLite read snapshot and include every merge-supported tombstone and operational rule needed to preserve future behavior.
- Public-safe packaging cannot trust flags, filenames, digests, or top-level allowlists in isolation. Use path-specific recursive schemas, exact inventories, canonical maintained families, source identity checks, bounded atomic output, and final privacy scans.
- Release automation should preserve the prior known-good directory until a new exact set is fully verified. Draft-state inspection, updater pairing, and pre-upload digest checks belong before the mutation boundary.
- Multi-bin Cargo packages need an explicit Tauri `mainBinaryName` plus artifact inspection. A successful compile is not proof that the app launches the intended executable.
- Centralize security-sensitive sinks. One sandboxed PDF iframe component is easier to guard than five duplicated sinks, and low-level archive parsing belongs behind a narrow database submodule.

## Sprint 78 Audit Follow-Up Remediation

- Crash-safety between schema DDL and the `user_version` bump makes workspaces unopenable after power loss. SQLite DDL is transactional, so each migration step should commit its schema and version bump in one transaction.
- Catch-up guards on recurrence must never fail workspace open. Cap the materialized window, persist an advanced `next_run_date`, and keep the workspace reachable so the user can fix the rule.
- Deletion semantics and the integrity audit are one contract. If the audit treats orphans as blocking, every delete path must cascade the same soft-delete tombstones the audit expects.
- Tauri command failures reject with a serialized payload object, not an `Error`. Frontend error formatting that does `String(cause)` renders `[object Object]`; handle the payload shape in one shared helper.
- Calendar-unit date math must preserve the day component. Month zooms that anchor to day 1 silently rewrite task dates; clamp to the target month's last day instead.
- Release tooling must resolve artifacts by content discovery, not one hardcoded directory layout. Local staging and `download-artifact` extraction layouts differ, and tests should cover both.
- Advisory CLI statuses need an explicit strict mode. A witness pack that only prints `warning` while exiting 0 gives CI a false pass; strict belongs in the workflow, not the default.
- Pin workflow actions to commit SHAs whenever secrets or signing material flow through them, and re-verify each SHA against its tag through the API rather than trusting the tag.

## v0.1.2 maintenance

- A backup can finish writing to SQLite's WAL while the main file is still one page long. Checkpoint and close the destination, compare the reported byte count with the finished file, and reopen a relocated copy without access to the original.
- Test workspace upgrades with a previous version still running. Older builds can keep a database open while a new client changes the attachment layout. Require exclusive access for the conversion and verify the old client rejects the new format afterward.
- Test PDF output with a real parser and inspect the rendered pages. Embedded fonts can preserve accented and complex text while a numeric date and its label still move to opposite ends of a mixed-direction row.
- Check wrapped names on the PDF cover and in task lists. A text extractor can recover every word even when two lines touch or a row border crosses a name. Include long assignees and check row order across page breaks.

## Windows and Linux installer verification

- A packaged app can fail at startup even when its build and executable checks pass. Install the exact staged files on disposable runners, verify their hashes and query the running app before preparing a draft.
- Keep package replacement and workspace migration separate. The broken v0.1.0 launcher cannot seed an upgrade fixture. Use v0.1.1 to test attachment conversion and the most recent working release to test upgrades from encrypted attachment storage.
- Inspect synthetic exports on the runner before it is discarded. This keeps private data out of downloadable test artifacts even when a regression introduces unwanted PDF metadata.
