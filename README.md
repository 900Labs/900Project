# 900Project

**Offline-first project management for teams that need capable software without subscriptions, servers, or reliable internet.**

900Project is a free, open-source desktop app. Plan a project, assign tasks, track spending and share progress reports. Your workspace stays on your computer, and you can work offline without an account.

[Download](#download) · [First steps](#first-steps) · [Data and privacy](#data-and-privacy) · [Build from source](#build-from-source)

## Why we built it

A team renovating a clinic needs to know which rooms are ready, what supplies are due and how much money is left. That work has to continue even when the network is down. 900Project is part of the [900 Labs impact mission](https://www.900labs.com/impact) to make practical software available to people and communities priced out of subscription tools.

> [!WARNING]
> **Do not install 900Project v0.1.0.** All eight installers leave you with an app that exits at startup. [Download v0.1.3 for Windows or Linux](#download). On macOS, [build from source](#build-from-source).

## Download

The current public release is [900Project v0.1.3](https://github.com/900Labs/900Project/releases/tag/v0.1.3) for Windows or Linux. This maintenance update improves project import checks and updates the desktop runtime and supporting libraries. The `.900proj` format remains compatible with v0.1.2.

**Upgrading?** [Copy your whole workspace first](#upgrading-an-existing-workspace). Opening an encrypted workspace from v0.1.1 or earlier upgrades its attachments automatically. The change is one-way. Workspaces already upgraded in v0.1.2 do not repeat this conversion.

| Platform | Download |
|---|---|
| Windows x64, downloads WebView2 if needed | [EXE](https://github.com/900Labs/900Project/releases/download/v0.1.3/900Project_0.1.3_x64-setup.exe) or [MSI](https://github.com/900Labs/900Project/releases/download/v0.1.3/900Project_0.1.3_x64_en-US.msi) |
| Windows x64, offline with WebView2 included | [EXE](https://github.com/900Labs/900Project/releases/download/v0.1.3/900Project_0.1.3_x64-setup-offline-webview2.exe) or [MSI](https://github.com/900Labs/900Project/releases/download/v0.1.3/900Project_0.1.3_x64_en-US-offline-webview2.msi) |
| Debian or Ubuntu x64 | [DEB](https://github.com/900Labs/900Project/releases/download/v0.1.3/900Project_0.1.3_amd64.deb) |
| Fedora x64 | [RPM](https://github.com/900Labs/900Project/releases/download/v0.1.3/900Project-0.1.3-1.x86_64.rpm) |
| Portable Linux x64 | [AppImage](https://github.com/900Labs/900Project/releases/download/v0.1.3/900Project_0.1.3_amd64.AppImage) |

The [release index](https://github.com/900Labs/900Project/releases/download/v0.1.3/release-index.json) lists SHA-256 checksums for all seven packages. The installers are unsigned, so your system may show a warning. Install updates manually. The in-app updater is disabled. There is no macOS installer in this release.

- For **Windows**, choose the standard EXE for a typical installation. Choose an offline package if you need WebView2 included. First-time setup on a disconnected PC without WebView2 remains untested. Keep workspaces and backups on a local drive.
- **Linux** packages require glibc 2.38 or newer. We tested the DEB and AppImage on Ubuntu 24.04 and the RPM on Fedora 43. To run the AppImage, open a terminal in the download folder and run `chmod +x 900Project_0.1.3_amd64.AppImage`, then `./900Project_0.1.3_amd64.AppImage`.

### Upgrading an existing workspace

1. **Quit 900Project everywhere.** Copy the whole workspace folder to a separate, protected location. Keep the database, its matching attachment folder (for example, `Team.sqlite` and `Team.sqlite.attachments`) and any SQLite journal files together. A v0.1.0 in-app backup alone omits attachments.
2. **Keep the copy untouched.** If coming from v0.1.1 or earlier with an encrypted workspace, allow space for both versions of the files. To go back to v0.1.1 after conversion, restore the untouched copy separately.
3. **Install v0.1.3.** On Windows, use the same installer type as before (EXE or MSI). Open the original workspace with your usual passphrase and PIN if enabled. If an encrypted attachment upgrade stops, keep the files together and reopen in v0.1.3 to resume.
4. **Test a new backup.** Select **Run integrity audit** and preview several attachments. Back up to a new destination. Copy the backup database and its matching `.attachments` folder together. With the original workspace offline, open the copied database and repeat the checks. The reported size counts the database alone.

### Check and restore a backup in the v0.1.4 development build

The public v0.1.3 installers use the manual steps above. In the development build, you can check a backup before you decide whether to restore it.

1. Keep the backup database and its matching `.attachments` folder together on a local drive. Close any running copy of 900Project that has the backup open.
2. Select **Restore a backup** and choose the backup database. For an encrypted backup, select **Encrypted backup** and enter its original passphrase. Enter the workspace PIN if it had one.
3. Select **Verify backup**. Review the project, task and attachment totals. You can stop here. If the check fails, keep the files intact and follow the [recovery guide](docs/architecture/backup-export-import-and-merge.md#guided-recovery).
4. To recover a copy, choose an unused filename in an existing local folder, then select **Restore to new location**. Select **Open restored workspace** when you are ready to switch. Check your projects and preview a few attachments before relying on the copy.

**Backup reminders** default to weekly. You can choose daily, every 30 days or off for each workspace. The reminder prompts you to make a backup yourself. After a successful backup, select **Check this backup** to verify it.

## What you can do

- Start from a template or plan your own tasks, subtasks, milestones, recurring work and dependencies.
- Switch between list, Kanban, Gantt and calendar views. See which tasks determine the finish date.
- Assign work, track time and compare actual spending with budgets and donor allocations.
- Export reports as CSV or PDF, or put together a PDF pack for the whole project.
- Exchange `.900proj` files with teammates and review conflicting edits when you import a project. There is no live sync.
- Choose English, French, Spanish, Arabic, Swahili or Hindi. Arabic uses a right-to-left layout. Some controls and PDF report headings remain in English.

## First steps

1. Under **Create workspace**, select **Browse** and choose where to save your database. For an encrypted workspace, select **Encrypt with SQLCipher** and enter a passphrase. Select **Create**.
2. Under **Create project**, enter a name such as *Clinic renovation*, choose a template and select **Add project**.
3. Under **Create task**, enter *Order paint*, set a due date and select **Add task**. Repeat for *Paint the waiting room* with a later due date. Switch to **Gantt** to see both tasks on the schedule.
4. Select **Export project PDF pack** to share a report. To keep a restorable copy of your work, use **Backup workspace** and keep the database and its matching `.attachments` folder together.

## Data and privacy

A workspace stores records in a local SQLite database and files in a separate attachment folder. A backup covers the workspace. A `.900proj` bundle transfers one project.

- **Encrypted workspaces.** Since v0.1.2, encryption covers the database, attachment contents and new backups. Attachment sizes and content hashes remain visible. In v0.1.1, attachments and their backup copies remain readable even when the database is encrypted. Protect older copies and snapshots.
- **Plain workspaces.** The database and attachments are readable on disk.
- **Exports.** Project bundles include readable data and attachments even when the workspace is encrypted. PDFs and CSVs are also readable. Opening an attachment in another app can leave a copy outside 900Project.

Use device encryption where possible and test a restore before relying on a backup. See the [upgrade and restore guide](docs/architecture/backup-export-import-and-merge.md#encrypted-attachment-storage).

## Build from source

The desktop app uses Tauri, Svelte 5 and Rust. The `main` branch can be ahead of the published installers.

### Prerequisites

- Node.js 22
- pnpm 10.6.2 (the version pinned in `package.json`)
- Stable Rust 1.92 or newer
- The [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/) for your operating system, including D-Bus development files on Linux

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

Run the baseline checks with `./scripts/verify-local.sh`. See [local validation](docs/process/local-validation.md) for additional checks and requirements.

## Documentation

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

## Contributing and support

- For questions and bug reports, start with the [support guide](SUPPORT.md).
- To contribute, read [CONTRIBUTING.md](CONTRIBUTING.md), the [starter kit](docs/contributors/starter-kit.md) and the [code of conduct](CODE_OF_CONDUCT.md). The [maintainer handoff pack](docs/maintainers/handoff-pack.md) covers project ownership.
- Report security issues privately through [SECURITY.md](SECURITY.md). Keep workspaces, project bundles, attachments, secrets, personal details and exploit information out of public issues.

## License

900Project is licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for attribution.
