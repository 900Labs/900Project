# 900Project

**Offline-first project management for teams that need capable software without subscriptions, servers, or reliable internet.**

> [!WARNING]
> **Do not install 900Project v0.1.0.** All eight packages exit before the desktop app opens. [Download v0.1.2 for Windows or Linux](#download) to fix the startup problem. On macOS, [build from source](#build-from-source).

900Project is an open-source desktop application for planning, delivering, and reporting on projects. It keeps the workspace on the user's device, works without a permanent internet connection, and packages the project data in portable formats that the user controls.

It is built with [Tauri](https://tauri.app/), [Svelte](https://svelte.dev/), Rust, SQLite, and optional SQLCipher encryption. The application targets Windows, macOS, and Linux.

## Download

Download [900Project v0.1.2](https://github.com/900Labs/900Project/releases/tag/v0.1.2) for Windows or Linux. This release encrypts attachments in encrypted workspaces, improves multilingual PDFs and fixes the reported backup size.

**Upgrading?** [Copy your whole workspace first](#upgrading-an-existing-workspace). Opening an older encrypted workspace in v0.1.2 upgrades it automatically. The change is one-way.

| Platform | Download |
|---|---|
| Windows x64, downloads WebView2 if needed | [EXE](https://github.com/900Labs/900Project/releases/download/v0.1.2/900Project_0.1.2_x64-setup.exe) or [MSI](https://github.com/900Labs/900Project/releases/download/v0.1.2/900Project_0.1.2_x64_en-US.msi) |
| Windows x64, offline with WebView2 included | [EXE](https://github.com/900Labs/900Project/releases/download/v0.1.2/900Project_0.1.2_x64-setup-offline-webview2.exe) or [MSI](https://github.com/900Labs/900Project/releases/download/v0.1.2/900Project_0.1.2_x64_en-US-offline-webview2.msi) |
| Debian or Ubuntu x64 | [DEB](https://github.com/900Labs/900Project/releases/download/v0.1.2/900Project_0.1.2_amd64.deb) |
| Fedora x64 | [RPM](https://github.com/900Labs/900Project/releases/download/v0.1.2/900Project-0.1.2-1.x86_64.rpm) |
| Portable Linux x64 | [AppImage](https://github.com/900Labs/900Project/releases/download/v0.1.2/900Project_0.1.2_amd64.AppImage) |

The [release index](https://github.com/900Labs/900Project/releases/download/v0.1.2/release-index.json) lists SHA-256 checksums for all seven packages. The installers are unsigned, so your system may show a warning. Install updates manually. The in-app updater is disabled. There is no macOS installer in this release.

- For **Windows**, choose one of the larger installers if you need WebView2 included. First-time setup on a disconnected PC without WebView2 remains untested. Keep workspaces and backups on a local drive.
- **Linux** packages require glibc 2.38 or newer. We tested the DEB and AppImage on Ubuntu 24.04 and the RPM on Fedora 43. To run the AppImage, open a terminal in the download folder and run `chmod +x 900Project_0.1.2_amd64.AppImage`, then `./900Project_0.1.2_amd64.AppImage`.

### Upgrading an existing workspace

1. **Quit 900Project everywhere.** Copy the whole workspace folder to a separate, protected location. Keep the database, its matching `.attachments` folder and any SQLite journal files together. A v0.1.0 in-app backup alone omits attachments.
2. **Keep the copy untouched.** Allow space for both versions of the files. To go back to v0.1.1, restore the untouched copy separately.
3. **Install v0.1.2.** On Windows, use the same installer type as before (EXE or MSI). Open the original workspace with your usual passphrase and PIN if enabled. If the upgrade stops, keep the files together and reopen in v0.1.2 to resume.
4. **Test a new backup.** Run the integrity audit and preview several attachments. Back up to a new destination. Copy the backup database and its matching `.attachments` folder together. With the original workspace offline, open the copied database and repeat the checks. The reported size counts the database alone.

## Why it exists

Modern business software often assumes reliable broadband, cloud infrastructure, international payment access, and a recurring software budget. Those assumptions exclude many of the organizations that could benefit most from capable operational tools.

900Project is part of the [900 Labs impact mission](https://www.900labs.com/impact): building enterprise-grade, permissively licensed tools for people and organizations priced out of mainstream business software. Four principles shape the project:

- **Free and open source:** no subscription is required to use the software.
- **Local-first:** core work and user data stay on the device.
- **Offline-first:** essential workflows do not depend on a server or a continuous connection.
- **Built to last:** portable data, documented architecture, and maintainer-owned validation reduce dependence on one vendor or contributor.

900Project is intended for small businesses, NGOs, contractors, public-sector teams, community organizations, and anyone else who needs serious project-management workflows under constrained operating conditions.

## What it does

### Plan and deliver work

- Hierarchical tasks with list, Kanban, Gantt, and calendar views
- Dependencies, milestones, critical-path visualization, drag-and-drop ordering, and timeline editing
- Project templates for software, NGO, construction, agriculture, and government workflows
- Recurring tasks, team members, labels, work calendars, and capacity profiles
- Single-active-timer time tracking and project dashboards

### Manage budgets and reporting

- Category budgets, donor allocations, expenses, actuals, and variance reporting
- Burndown, burnup, velocity, utilization, and calendar reporting
- Offline CSV exports and Rust-generated PDF reports or full project packs
- Compact project summaries suitable for sharing through messaging tools

### Keep data local and portable

- SQLite workspaces with optional SQLCipher encryption
- Local, content-addressed attachment storage
- Workspace backups and portable `.900proj` project bundles
- Checksum validation, conflict review, and explicit keep-local/use-incoming import resolution
- An append-only change log that preserves the foundation for future peer-to-peer synchronization

### Support real-world operations

- English, French, Spanish, Arabic, Swahili, and Hindi interface coverage, including Arabic RTL layout
- Native file dialogs and platform-owned open/reveal actions
- Workspace integrity checks and bounded repair for orphaned attachment blobs
- Public-safe support bundles, issue reproduction kits, compatibility fixtures, and recovery evidence for maintainers

## Privacy and security model

900Project does not require an account or hosted backend for its core workflows. Workspace data is stored locally, and the application does not need to send project content to 900 Labs.

In v0.1.2, encrypted workspaces protect the database, attachment contents and new backup copies. Attachment sizes and content hashes remain visible. Plain workspaces store attachments without encryption.

In v0.1.1, SQLCipher protects the database in an encrypted workspace, but attachments and their backup copies remain readable on disk. Protect older backups, snapshots and original files. See the [upgrade and restore guide](docs/architecture/backup-export-import-and-merge.md#encrypted-attachment-storage).

Portable `.900proj` exports include readable project data and attachments. PDF and CSV exports are also readable. Opening an attachment externally can leave a copy with the operating system or another application. Use device encryption, protect exported files and test a restore before relying on a backup.

Security issues should be reported through the process in [SECURITY.md](SECURITY.md). Do not put private workspaces, project bundles, attachments, secrets, personal data, or exploit details in a public issue.

## Architecture

```text
Svelte 5 interface
        │
        │ typed Tauri commands and events
        ▼
Rust application layer
        │
        ├── SQLite / SQLCipher workspace
        ├── local attachment store
        ├── import, export, backup, and integrity services
        └── Rust PDF generation
```

The desktop boundary is deliberate: the frontend owns interaction and rendering, while Rust owns workspace lifecycle, persistence, migrations, filesystem-sensitive operations, import/export, and PDF generation. See the [architecture overview](docs/architecture/overview.md) for the full design.

## Build from source

### Prerequisites

- Node.js 22
- pnpm 10.6.2 (the version pinned in `package.json`)
- Stable Rust
- The [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/) for your operating system

### Run the desktop app

```bash
git clone --branch main https://github.com/900Labs/900Project.git
cd 900Project
corepack enable
pnpm install --frozen-lockfile
pnpm run tauri:dev
```

`pnpm run dev` starts only the browser-facing Svelte shell. Native workspace, database, dialog, and filesystem features require the Tauri desktop runtime, so use `pnpm run tauri:dev` for normal development.

### Create a local production build

```bash
pnpm run tauri:build
```

Tauri writes platform-specific bundles under `src-tauri/target/release/bundle/`.

## Validate a checkout

The repository's baseline validation command runs frontend checks, linting, unit tests, maintainer and release-tool tests, a production frontend build, Rust formatting and compilation checks, and Rust tests:

```bash
./scripts/verify-local.sh
```

The Playwright browser-shell smoke also runs in CI with an owned Vite server. Heavier generated compatibility, transfer, recovery, and performance fixtures remain separate opt-in profiles. See [local validation](docs/process/local-validation.md) for the exact commands and environment notes.

## Contributing

Contributions are welcome. Start with:

- [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, test, and pull-request workflow
- [Community contributor starter kit](docs/contributors/starter-kit.md) for a bounded first contribution
- [Maintainer handoff pack](docs/maintainers/handoff-pack.md) for architecture and operational ownership
- [Support guide](SUPPORT.md) for questions and non-security problems
- [Code of conduct](CODE_OF_CONDUCT.md) for community expectations

Please keep changes compatible with the project's core constraints: offline operation, local data ownership, portable data, modest resource use, and cross-platform behavior.

## Project documentation

- [Architecture overview](docs/architecture/overview.md)
- [Audit hardening boundaries](docs/architecture/audit-hardening.md)
- [Core data and search architecture](docs/architecture/core-entities-and-search.md)
- [Backup, export/import, and merge architecture](docs/architecture/backup-export-import-and-merge.md)
- [Print-ready PDF architecture](docs/architecture/print-ready-pdf-layouts.md)
- [Local validation](docs/process/local-validation.md)
- [Release process](docs/process/release.md)
- [Issue triage](docs/maintainers/issue-triage.md)
- [Roadmap](docs/roadmaps/post-v1.1-polish.md)

Detailed architecture decisions, process guides, historical sprint notes, and maintainer evidence live under [`docs/`](docs/).

## 900 Labs

900 Labs builds open-source business software around a simple belief: access to useful technology should not be determined by geography, purchasing power, or connectivity. Learn more at [900labs.com/impact](https://www.900labs.com/impact).

## License

900Project is licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for attribution information.
