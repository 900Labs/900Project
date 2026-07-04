# Validation Receipts

Sprint 57 adds one repo-owned receipt format for contributor and maintainer validation handoff. Use `npm run maintainer:validation:receipt` when the next need is not another validation run but one machine-readable record of which repo-owned validation profile, proof surfaces, and environment caveats actually apply.

## Purpose

The receipt exists to stop reviewer or maintainer handoff from turning into chat archaeology.

It should answer:

- which reviewed validation profile applies to the change
- which exact repo-owned commands belong to that profile
- which repo-owned artifact paths or command-output surfaces prove the result
- which environment caveats still matter for interpreting the proof

The receipt is intentionally narrow:

- it does not execute validation commands
- it does not collect telemetry
- it does not copy live workspace databases, attachment blobs, or secret-bearing local state
- it does not invent ad hoc commands outside the current repo-owned validation surface

## Command

Run from the repo root:

```bash
npm run maintainer:validation:receipt -- \
  --profile maintainer-durability \
  --caveat codex-local-node-stall \
  --output-path artifacts/validation-receipts/maintainer-durability.json
```

The command prints one machine-readable JSON report to stdout and, when `--output-path` is supplied, writes the receipt JSON to that path.

To inspect the maintained profile catalog first:

```bash
npm run maintainer:validation:receipt -- --list-profiles
```

For merge closeout when GitHub Actions failed before runner startup for billing reasons, keep the closeout receipt path local and record the caveat explicitly:

```bash
npm run maintainer:validation:receipt -- \
  --profile closeout \
  --caveat ci-billing-blocked \
  --output-path artifacts/validation-receipts/closeout.json
```

For repo temp-artifact cleanup or disk-pressure handoff:

```bash
npm run maintainer:validation:receipt -- \
  --profile maintainer-temp-hygiene \
  --output-path artifacts/validation-receipts/maintainer-temp-hygiene.json
```

For repo-local generated artifact cleanup or release-evidence handoff:

```bash
npm run maintainer:validation:receipt -- \
  --profile maintainer-repo-artifacts \
  --output-path artifacts/validation-receipts/maintainer-repo-artifacts.json
```

## Maintained Profiles

Contributor profile ownership stays downstream of [Contributor validation sandbox](../contributors/validation-sandbox.md), and command-level environment troubleshooting stays downstream of [Local validation](local-validation.md).

### Contributor Profiles

- `docs-and-command-surface`
  - commands:
    - `npm run contributor:validation:sandbox`
    - `npm run contributor:starter:check`
  - proof surface:
    - JSON printed to stdout from both commands
- `fixture-refresh`
  - commands:
    - `npm run contributor:validation:sandbox`
    - `npm run fixtures:transfer:refresh`
    - `npm run fixtures:transfer:smoke`
  - proof surface:
    - `artifacts/transfer-fixtures/catalog.json`
- `evidence-rerun`
  - commands:
    - `npm run contributor:validation:sandbox`
    - `npm run compatibility:matrix:run`
    - `npm run performance:gates:run`
    - `npm run maintainer:recovery:fixtures`
  - proof surface:
    - `artifacts/compatibility-matrix/report.json`
    - `artifacts/performance-gates/report.json`
    - `artifacts/recovery-incident-fixtures/report.json`
- `closeout`
  - commands:
    - `./scripts/verify-local.sh`
  - proof surface:
    - command output
    - failing step name, if any

### Maintainer Profiles

- `maintainer-evidence-freshness`
  - commands:
    - `npm run maintainer:evidence:freshness`
  - proof surface:
    - JSON printed to stdout from `npm run maintainer:evidence:freshness`
- `maintainer-durability`
  - commands:
    - `npm run maintainer:durability:check`
  - proof surface:
    - JSON printed to stdout from `npm run maintainer:durability:check`
    - `artifacts/recovery-drill/report.json`
    - `artifacts/compatibility-matrix/report.json`
- `maintainer-temp-hygiene`
  - commands:
    - `npm run maintainer:temp-hygiene`
  - proof surface:
    - JSON printed to stdout from `npm run maintainer:temp-hygiene`
- `maintainer-repo-artifacts`
  - commands:
    - `npm run maintainer:artifact-hygiene`
  - proof surface:
    - JSON printed to stdout from `npm run maintainer:artifact-hygiene`
- `maintainer-rotation`
  - commands:
    - `npm run maintainer:rotation:drill`
  - proof surface:
    - JSON printed to stdout from `npm run maintainer:rotation:drill`

## Maintained Caveats

Use `--caveat <id>` only for caveats that actually applied to the proof you are handing over.

- `fresh-clone-dependencies`
  - dependencies had to be installed in this checkout before the profile commands were usable
- `verify-local-pnpm-runner`
  - `./scripts/verify-local.sh` was run with `VERIFY_FRONTEND_RUNNER=pnpm`
- `verify-local-npm-exec-runner`
  - `./scripts/verify-local.sh` was run with `VERIFY_FRONTEND_RUNNER=npm-exec`
- `codex-local-node-stall`
  - the Codex desktop environment made local Node-based frontend validation silent or stalled, so the authoritative proof came from a normal terminal or CI
- `ci-billing-blocked`
  - GitHub Actions failed before runner startup for external billing reasons, so use the local closeout proof surfaces and record this caveat on the receipt explicitly

If the handoff needs a caveat that is not in this list, update this doc, `scripts/validation-profiles.js`, the Sprint 57 note, and `LEARNINGS.md` together instead of burying the caveat in chat.

## Output Contract

The written receipt records:

- `format_version`
  - current schema version for the receipt payload
- `receipt_type`
  - fixed value `validation-receipt`
- `generated_at`
  - local generation timestamp for the handoff artifact
- `repo`
  - current git branch and commit, when available
- `boundaries`
  - explicit reminder that the receipt is declarative, local, and public-safe
- `profile`
  - the selected validation profile, exact commands, proof surfaces, owner docs, stop-and-ask guidance, supported caveat IDs, and the caveats that actually applied

The receipt does not prove success by itself. The proof remains the listed stdout JSON or repo-owned artifact paths. Attach those proof surfaces alongside the receipt when you hand work to a reviewer or future maintainer.

## Intended Workflow

1. Pick the narrowest maintained validation profile that matches the change.
2. Run the actual validation commands for that profile.
3. Generate the receipt with the matching `--profile` and any caveat IDs that actually applied.
4. Attach the receipt plus the listed proof surfaces.
5. If the proof still depends on private workspace content or improvised shell notes, stop and fix the validation lane instead of widening the handoff artifact.

## Validation

Focused command-level coverage lives in:

```bash
node --test scripts/maintainers/validation-receipts.test.js
```

The broader validation path is:

- focused command contract: `npm run maintainer:validation:receipt -- --profile <id> --output-path <path>`
- focused test coverage: `node --test scripts/maintainers/validation-receipts.test.js`
- maintainer suite: `npm run test:maintainers`
- baseline repo verifier: `./scripts/verify-local.sh`
