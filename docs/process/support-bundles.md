# Support Bundles

Sprint 44 adds a backend-owned support-bundle export for public-safe issue reports and maintainer handoff. The bundle is a deterministic JSON artifact written by Rust to a reviewed output path from the app's transfer panel.

## Purpose

Use a support bundle when you need a reproducible diagnostic snapshot without attaching:

- a live workspace database
- a `.900proj` bundle
- attachment blobs
- screenshots of private project content

The support bundle is not a backup and it is not importable. It is a support artifact only.

## Contract

The current JSON contract is `format_version: 1` and includes:

- `app`
  - package version
  - OS and CPU architecture
  - updater state, current updater version, and any disabled reason
- `workspace`
  - encrypted or not
  - lock enabled or not
  - whether the current session is locked
  - total and active project counts
  - total and overdue task counts
- `settings`
  - `total_settings`
  - `included_settings`
  - `redacted_keys`
- `repo_evidence`
  - `release_evidence_ledger`
  - `transfer_fixture_catalog`
  - `performance_report`
- `diagnostics`
  - warning entries when repo-owned evidence is missing or unparseable
- `redactions`
  - the categories intentionally excluded from the artifact

## Include and Exclude Rules

Included by design:

- aggregate counts and booleans
- updater status
- the whitelisted `locale` setting
- repo-relative evidence pointers with sizes, SHA-256 hashes, and compact summary facts

Excluded by design:

- absolute workspace paths
- project names, task titles, descriptions, notes, and other workspace rows
- attachment blobs or preview payloads
- passphrases
- `app_lock.pin_hash`
- generic environment secrets or release credentials
- full copies of release, fixture, or performance artifacts

Current settings policy:

- `locale` is included in `included_settings`
- every other setting key is listed only under `redacted_keys`

## Repo Evidence Pointers

Support bundles summarize three repo-owned artifacts when they exist:

- `release-publish/release-evidence-ledger.json`
- `artifacts/transfer-fixtures/catalog.json`
- `artifacts/performance-gates/report.json`

Each pointer records:

- whether the file was available
- the repo-relative path
- file size when known
- SHA-256 checksum when known
- compact facts derived from the JSON payload

If one of those files is missing, or exists but cannot be parsed as JSON, the bundle keeps the pointer and adds a warning entry under `diagnostics`.

This means a packaged build or a clone without generated artifacts can still emit a safe support bundle. It just reports that the repo-owned evidence was unavailable instead of pretending it exists.

## Public Issue Guidance

Default workflow:

1. Export the support bundle from the app.
2. Run `npm run maintainer:issue-kit -- --support-bundle /path/to/exported.support-bundle.json --output-dir /path/to/issue-kit`.
3. Attach `issue-summary.md`, `issue-reproduction-kit.json`, the copied support bundle, and any copied repo-owned evidence under `evidence/`.
4. Add manual reproduction steps and the exact app build or branch.
5. If the maintainer also needs one end-to-end recovery answer, run [Recovery and durability drill](recovery-durability-drill.md) separately instead of widening the support bundle itself.
6. Only attach a workspace, `.900proj`, or private file separately if the issue cannot be reproduced from public fixtures or the redacted bundle.

Sprint 49 keeps the support-bundle JSON contract unchanged. The repo-owned issue kit command packages that bundle with one public-safe allowlist of repo evidence from the current checkout:

- `release-publish/release-evidence-ledger.json`
- `artifacts/transfer-fixtures/catalog.json`
- `artifacts/performance-gates/report.json`
- `artifacts/compatibility-matrix/report.json`

If one of those repo-owned files is missing, the issue kit records the gap explicitly instead of silently skipping it.

Do not paste private workspace content into the issue just because the support bundle is available. The bundle is intentionally narrow.

## Sample Output

Illustrative example:

```json
{
  "format_version": 1,
  "app": {
    "version": "0.1.0",
    "platform": "darwin",
    "arch": "aarch64",
    "updater": {
      "current_version": "0.1.0",
      "platform": "darwin-aarch64",
      "enabled": false,
      "disabled_reason": null
    }
  },
  "workspace": {
    "encrypted": true,
    "lock_enabled": true,
    "lock_session_locked": false,
    "total_projects": 3,
    "active_projects": 2,
    "total_tasks": 14,
    "overdue_tasks": 1
  },
  "settings": {
    "total_settings": 2,
    "included_settings": [
      {
        "key": "locale",
        "value": "en"
      }
    ],
    "redacted_keys": [
      "app_lock.pin_hash"
    ]
  },
  "repo_evidence": {
    "release_evidence_ledger": {
      "available": true,
      "workspace_relative_path": "release-publish/release-evidence-ledger.json",
      "size_bytes": 512,
      "sha256": "abc123",
      "facts": [
        {
          "key": "release_tag",
          "value": "v0.1.0"
        }
      ]
    },
    "transfer_fixture_catalog": {
      "available": true,
      "workspace_relative_path": "artifacts/transfer-fixtures/catalog.json",
      "size_bytes": 256,
      "sha256": "def456",
      "facts": [
        {
          "key": "fixture_count",
          "value": "2"
        }
      ]
    },
    "performance_report": {
      "available": false,
      "workspace_relative_path": "artifacts/performance-gates/report.json",
      "size_bytes": null,
      "sha256": null,
      "facts": [
        {
          "key": "status",
          "value": "missing"
        }
      ]
    }
  },
  "diagnostics": [
    {
      "source": "performance_report",
      "level": "warning",
      "code": "missing",
      "message": "Repo-owned support evidence is not available at artifacts/performance-gates/report.json."
    }
  ],
  "redactions": [
    "absolute_workspace_paths",
    "workspace_rows",
    "attachment_blobs",
    "attachment_content",
    "passphrases",
    "pin_hashes",
    "generic_environment_secrets"
  ]
}
```

The exact facts and diagnostics vary with the repo state, but the redaction boundary should not.
