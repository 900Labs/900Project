# Security Policy

900Project is an offline-first desktop application. Security reports should minimize public detail until a maintainer can assess impact and coordinate a fix.

## Supported Versions

| Version | Status |
| --- | --- |
| `0.1.x` | Public release foundation |

Pre-release branches and local development builds are supported only when the report includes enough public-safe evidence to reproduce the issue from the repository.

## Reporting A Vulnerability

Report vulnerabilities privately through [GitHub's private vulnerability reporting form](https://github.com/900Labs/900Project/security/advisories/new).

If private advisories are unavailable, open a minimal public issue that says you need to report a security issue. Do not include exploit details, secrets, private workspace data, private `.900proj` bundles, attachment blobs, or local absolute paths in that public issue.

Include public-safe context when possible:

- affected version or commit
- platform
- impacted area such as workspace encryption, import/export, updater, release artifacts, support bundles, or Tauri capabilities
- whether the issue is reproducible from public fixtures or generated repo evidence

## Scope

In scope:

- local workspace confidentiality or integrity defects
- import/export or `.900proj` handling that can corrupt or expose data
- updater, release, signing, or artifact-verification weaknesses
- Tauri capability or plugin-surface regressions
- support-bundle or issue-kit privacy leaks

## At-rest protection and app lock

In v0.1.1, SQLCipher protects the workspace database while attachments and their backup copies remain plaintext. The v0.1.2 source adds authenticated encryption for those files in encrypted workspaces. The attachment key stays inside the SQLCipher database. File sizes and content hashes remain visible. Plain workspaces retain plaintext storage.

Before upgrading an older encrypted workspace, make a separate backup with its matching attachment folder. Earlier backups, original files and snapshots may still contain plaintext. Portable project bundles, PDFs and CSVs remain readable. External applications can retain decrypted copies after 900Project closes. Use device encryption and protect anything you export or share. See [encrypted attachment storage](docs/architecture/backup-export-import-and-merge.md#encrypted-attachment-storage).

The in-app lock gates workspace access while 900Project is running. New PINs use a salted, iterated digest and constant-time verification. A workspace created with v0.1.0 retains its original digest until the user supplies the correct PIN, when the app upgrades it atomically.

Out of scope:

- social engineering
- denial-of-service against GitHub or third-party services
- reports requiring private user data without a public-safe reproduction path
- broad scanning or probing outside this repository and its published artifacts

## Handling

Maintainers should acknowledge security reports, reproduce from public-safe evidence where possible, keep fixes scoped, and add regression coverage when practical. Public disclosure should wait until maintainers have a fix or a documented mitigation path.
