# Fixture Provenance Ledger

Sprint 58 adds one repo-owned ledger for public fixtures and generated evidence. Use `npm run maintainer:provenance:ledger` when the next question is not "can I rerun this?" but "which repo-owned artifact family owns this path, how is it refreshed, and how long is it safe to keep?"

## Entry Points

From the repository root:

```bash
npm run maintainer:provenance:ledger
```

The default output path is `artifacts/fixture-provenance-ledger/report.json`.

To write the report somewhere else:

```bash
npm run maintainer:provenance:ledger -- \
  --output-path /tmp/900project-fixture-provenance.json
```

To inspect the maintained family catalog without writing a report:

```bash
npm run maintainer:provenance:ledger -- --list-families
```

## Maintained Artifact Families

The Sprint 58 catalog currently registers these public-safe families:

- transfer fixtures
- performance gates
- compatibility matrix
- recovery drill
- recovery incident fixtures
- release evidence ledger
- release witness pack
- validation receipts

The shared catalog lives in `scripts/fixture-provenance-families.js`. Later dossier or handoff tooling should reuse that catalog instead of retyping artifact ownership in another file.

## What The Ledger Records

For each family, the report records:

- the canonical owner command
- the provenance classification
- the current artifact paths and whether they exist in the working tree
- the refresh cadence and refresh triggers
- the canonical process docs
- the safe-retention rule
- the stop-and-ask boundary

## Provenance Classifications

- `synthetic`
  - generated entirely from repo-owned generators or fixture builders
- `derived-local`
  - derived from repo-owned commands over the current checkout and maintained artifact surface
- `copied-and-derived`
  - copies repo-owned public-safe evidence into a review pack and adds derived metadata on top

These labels are descriptive, not aspirational. If a family no longer fits its label, update the catalog, this doc, `docs/process/local-validation.md`, the active sprint note, and `LEARNINGS.md` in the same branch.

## Update Rules

- Keep `scripts/fixture-provenance-families.js` as the single shared family catalog.
- Add a new family to the ledger before dossier or maintainer docs depend on it.
- Report missing artifacts explicitly instead of silently synthesizing them from private machine state.
- If an artifact family changes owner command or retention expectations, update this doc, the maintainer routing docs, and the evidence-freshness checks in the same sprint.

## Scope Boundary

- This is not a generic artifact manager.
- This must not package live workspace databases, attachment blobs, or secret-bearing environment state.
- This should explain the repo-owned public-safe surface already in the repo, not invent new runtime authority.
