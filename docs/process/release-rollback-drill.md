# Release Rollback Drill

This drill turns Sprint 41's release-evidence requirement into a repeatable maintainer path. Use it when rehearsing a release candidate, proving recovery steps to a reviewer, or recovering after one bad staged artifact or one interrupted draft publish.

## Inputs

- `release-downloads/` with the per-variant staged artifacts and `release-manifest.json` files.
- `release-publish/` with the flattened publish directory produced by `npm run release:publish:assets`.
- `release-publish/release-evidence-ledger.json` written by `npm run release:ledger` or automatically by `npm run release:publish:assets`.
- `docs/process/release.md` for the full release contract.
- `artifacts/transfer-fixtures/catalog.json` when public transfer fixtures were refreshed for the rehearsal. If it is missing, rerun `pnpm run fixtures:transfer:refresh` and `pnpm run fixtures:transfer:smoke` before closing the drill.

Use the same `--release-scope` and updater setting as the original run throughout recovery. For a full rehearsal use `all` in place of `windows-linux`. The updater repair example applies only to signed builds.

## Release Rehearsal Path

1. Start from `main` after the target sprint is merged.
2. Run `./scripts/verify-local.sh`.
3. Run `pnpm run fixtures:transfer:smoke` so the release evidence references the same public transfer cases used for import/export regressions.
4. Trigger the manual `Release` workflow or collect an equivalent local `release-downloads/` tree.
5. Build the publish directory and evidence ledger:

```bash
npm run release:publish:assets -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --repo 900Labs/900Project \
  --sign-updater false
```

6. Inspect `release-publish/release-evidence-ledger.json`:
   - confirm the three `windows-linux` variants or all five `all` variants match the selected scope
   - confirm the `release_index`, optional `latest_json`, and per-variant manifests point at the expected files
   - confirm the rollback scenario list matches the recovery paths below
7. Generate a release witness pack for reviewer handoff or release signoff:

```bash
npm run release:witness -- \
  --release-scope windows-linux \
  --ledger-path release-publish/release-evidence-ledger.json \
  --output-dir release-witness
```

8. If the release is meant to publish, rerun the verified upload path:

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

## Evidence To Record

- Release tag.
- GitHub workflow run URL when available.
- `release-publish/release-evidence-ledger.json`.
- `release-publish/release-index.json`.
- `release-witness/release-witness.json` when the witness pack was generated.
- `release-publish/latest.json` when updater signing was enabled.
- `artifacts/transfer-fixtures/catalog.json` or the explicit regeneration commands used before the drill.

## Rollback Paths

### One bad staged artifact

1. Replace only the affected variant's staged directory by rerunning `node scripts/release/stage-release-artifacts.js ...`.
2. Rebuild the flattened publish directory:

```bash
npm run release:publish:assets -- \
  --release-scope windows-linux \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.1 \
  --repo 900Labs/900Project \
  --sign-updater false
```

3. Reinspect `release-publish/release-evidence-ledger.json` to confirm the corrected manifest and artifact pointers changed together.
4. Rerun `npm run release:witness -- --release-scope windows-linux --ledger-path release-publish/release-evidence-ledger.json --output-dir release-witness`.
5. Upload only after the rebuilt ledger, witness pack, and publish verification are clean.

### One failed updater manifest or note change

1. Keep `release-downloads/` intact.
2. Rebuild only the updater-manifest-dependent outputs:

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

3. Confirm the regenerated `latest.json`, `release-evidence-ledger.json`, and `release-witness/release-witness.json` now agree after rerunning `npm run release:witness -- --release-scope windows-linux --ledger-path release-publish/release-evidence-ledger.json --output-dir release-witness`.

### Interrupted draft release publish

1. Reuse the already-verified `release-publish/` directory.
2. Rerun only the upload step:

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

3. Keep the existing `release-evidence-ledger.json` and `release-witness/release-witness.json` with the rehearsal notes for reviewer handoff.

## Guardrails

- Do not patch only `release-publish/` when a staged artifact is wrong. Restage the owning variant so the artifact and `release-manifest.json` stay coupled.
- Do not skip the ledger rewrite on recovery runs. A stale ledger defeats the point of the drill.
- Do not claim transfer coverage from memory. Either point at `artifacts/transfer-fixtures/catalog.json` or record the exact commands used to regenerate it.
