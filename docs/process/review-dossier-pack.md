# Review Dossier Pack

Sprint 59 adds one repo-owned dossier command for reviewer handoff when a change or bug crosses issue-kit, compatibility, performance, recovery, and release evidence at the same time.

## Purpose

Use `npm run maintainer:review:dossier` when the next need is not another narrow proof artifact, but one public-safe folder that explains:

- which validation receipt anchors the review claim
- which issue-kit or fixture-family context the handoff is built around
- which repo-owned evidence was copied into the dossier
- which copied repo-owned entries still point back to a linked source path in the generating checkout
- which optional evidence families were intentionally not included or were missing

The dossier is intentionally bounded:

- it does not execute release, recovery, or product flows for you
- it does not copy live workspace databases, attachment blobs, `.900proj` bundles, or secret-bearing environment state
- it does not widen the repo into a generic archive builder

## Command

Run from the repo root with exactly one primary context.

Issue-kit-driven handoff:

```bash
npm run maintainer:review:dossier -- \
  --validation-receipt artifacts/validation-receipts/closeout.json \
  --provenance-ledger artifacts/fixture-provenance-ledger/report.json \
  --issue-kit-dir /tmp/900project-issue-kit \
  --release-witness-dir release-witness \
  --recovery-incident-root artifacts/recovery-incident-fixtures \
  --output-dir /tmp/900project-review-dossier
```

Fixture-family-driven handoff:

```bash
npm run maintainer:review:dossier -- \
  --validation-receipt artifacts/validation-receipts/closeout.json \
  --provenance-ledger artifacts/fixture-provenance-ledger/report.json \
  --fixture-family transfer-fixtures \
  --output-dir /tmp/900project-review-dossier
```

Exactly one of these is required:

- `--issue-kit-dir <path>`
- `--fixture-family <id>`

Optional evidence inputs:

- `--release-witness-dir <path>`
- `--recovery-incident-root <path>`

## Output Contract

The command writes:

- `review-dossier.json`
- `review-dossier.md`
- `inputs/validation-receipt/receipt.json`
- `inputs/fixture-provenance-ledger/report.json`
- copied allowlisted evidence under `evidence/`

When present, the copied evidence surface is limited to these managed roots:

- `evidence/issue-kit/`
- `evidence/release-witness/`
- `evidence/recovery-incident-fixtures/`
- `evidence/artifacts/compatibility-matrix/report.json`
- `evidence/artifacts/performance-gates/report.json`
- copied fixture-family artifacts named by the reviewed provenance ledger

Each copied repo-owned workspace entry records both:

- `copied_output_relative_path`
- `source_workspace_relative_path`

That source path is the linked repo path for the copied dossier entry. The dossier therefore makes copied-versus-linked provenance explicit without trusting arbitrary filesystem roots.

## Evidence Rules

- Copy only repo-owned public-safe evidence or generated dossier metadata.
- Record missing evidence explicitly instead of silently omitting it.
- Treat omitted optional surfaces as not included, not as failures.
- Reuse the reviewed fixture provenance ledger instead of inventing a second ownership map.
- Refuse private workspace databases, attachment blobs, and secret-bearing environment material by default.
- Validation receipts, provenance ledgers, issue kits, release witnesses, recovery packs, and incidents are normalized through path-specific schemas; a `public_safe` flag is not authorization.
- Fixture families and paths must match the repo-maintained provenance definitions exactly. Arbitrary ledger-directed repo paths are rejected.
- Copied inventories, digests, status counts, recovery classifications, scenario slugs/paths, and artifact proof variants are recomputed and reconciled exactly.
- Sources and outputs must be canonical, non-overlapping, and free of symlink/hard-link escapes. Output is built in a sibling temporary directory and atomically replaces the prior dossier only after the final privacy scan passes.

## Context Rules

Issue-kit context is the right default when the handoff already depends on one reviewed support snapshot plus copied repo evidence.

Fixture-family context is narrower. Use it when the handoff should point at one provenance-ledger family such as `transfer-fixtures` without copying a larger issue kit first.

The validation receipt is always required because the dossier is a reviewer handoff artifact, not a claim detached from the exact proof surface that generated it.

## Validation

Focused command-level coverage lives in:

```bash
node --test scripts/maintainers/review-dossier-pack.test.js
```

The broader validation path is:

- focused command contract: `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>`
- focused test coverage: `node --test scripts/maintainers/review-dossier-pack.test.js`
- maintainer routing owners: `npm run maintainer:evidence:freshness` and `npm run maintainer:rotation:drill`
- baseline repo verifier: `./scripts/verify-local.sh`
