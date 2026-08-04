# Release Witness Pack

Sprint 50 adds one repo-owned command that turns reviewed release evidence into one auditable witness folder. Use it when a maintainer needs to prove what was staged, what was flattened into `release-publish/`, how updater metadata lines up, and whether an optional GitHub release snapshot still matches the local publish set.

## Purpose

The witness pack is for release provenance, not for issue intake and not for recovery by itself. It should answer:

- which repo-owned release evidence was copied from the current checkout
- which release evidence was missing or not applicable
- whether `release-index.json` still matches the staged manifests
- whether the flattened publish directory still matches the manifest inventory
- whether `latest.json` still matches the updater artifacts and release notes
- whether an optional supplied GitHub release snapshot still matches the verified local publish assets

## Command

Run from the repo root after `release-publish/release-evidence-ledger.json` exists:

```bash
npm run release:witness -- \
  --ledger-path release-publish/release-evidence-ledger.json \
  --output-dir release-witness
```

Optional external GitHub release state can be supplied from a reviewed JSON snapshot:

```bash
npm run release:witness -- \
  --ledger-path release-publish/release-evidence-ledger.json \
  --output-dir release-witness \
  --github-release-snapshot /absolute/path/to/github-release-snapshot.json
```

The CLI prints one human-readable status line. The machine-readable source of truth is the written `release-witness.json`.

## Output Contract

The command writes:

- `release-witness/release-witness.json`
- copied local release evidence under `release-witness/evidence/`
- one derived boundary report at `release-witness/evidence/release-boundary/release-boundary-regressions.json`
- one optional copied GitHub release snapshot at `release-witness/evidence/github-release/github-release-snapshot.json`

The witness manifest records:

- `local_evidence`
  - copied, missing, or not-applicable release evidence entries
- `local_publish_inventory`
  - SHA-256 and size facts for the current `release-publish/` tree
- `publish_manifest_delta`
  - staged manifests versus `release-index.json`
  - publish directory versus manifest inventory
- `updater_provenance`
  - expected updater targets, `latest.json` alignment, signature-file presence, and release-note consistency
- `boundary_regression`
  - the current repo-owned release-boundary report derived during witness generation
- `optional_github_release_state`
  - optional supplied external release facts and the delta versus the current local publish inventory

Every imported manifest, ledger pointer, updater relationship, and optional snapshot is validated against a path-specific schema. Variant, artifact, snapshot-name, and upload-candidate sets must be exact and unique. The pack writes normalized evidence rather than copying raw JSON with unreviewed extra fields.

## Maintained Boundaries

- No live network requests are made. Optional GitHub release state must come from an explicit supplied JSON snapshot.
- No secrets, environment dumps, or maintainer-local credential files are copied into the witness pack.
- Relative input paths are resolved against the current workspace root and are rejected if they escape it.
- The output directory must not live inside the publish directory. Evidence packaging is intentionally separate from release publication.
- Input/output roots cannot overlap and no symlink or hard-link source is followed.
- Reruns build and scan a sibling temporary directory, then atomically replace the prior witness output. A failure preserves the prior known-good output.
- Large release binaries are inventoried with streaming hashes; public copied text/JSON output retains bounded file/count/total limits.

## Intended Workflow

1. Build or download the staged release artifacts into `release-downloads/`.
2. Run `npm run release:publish:assets -- ...` so `release-publish/` and `release-evidence-ledger.json` reflect the verified local release set.
3. Run `npm run release:witness -- ...`.
4. If reviewer handoff or release debugging needs GitHub release state, export a reviewed JSON snapshot and rerun with `--github-release-snapshot ...`.
5. Use `release-witness/release-witness.json` plus the copied evidence folder as the release-review attachment set instead of reconstructing provenance from workflow logs.

## Validation

Focused command-level coverage lives in:

```bash
node --test scripts/release/release-witness-pack.test.js
```

The broader validation path is:

- focused command contract: `node --test scripts/release/release-witness-pack.test.js`
- release-script suite: `npm run test:release`
- baseline repo verifier: `./scripts/verify-local.sh`
