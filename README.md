# 900Project

**Offline-first project management for teams that need capable software without subscriptions, servers, or reliable internet.**

900Project is a free, open-source desktop app. Plan a project, assign tasks, track spending and share progress reports. Your workspace stays on your computer, and you can work offline without an account.

[Download](#download) · [First steps](#first-steps) · [Data and privacy](#data-and-privacy) · [Build from source](#build-from-source)

## Why we built it

A team renovating a clinic needs to know which rooms are ready, what supplies are due and how much money is left. That work has to continue even when the network is down. 900Project is part of the [900 Labs impact mission](https://www.900labs.com/impact) to make practical software available to people and communities priced out of subscription tools.

> [!WARNING]
> **Do not install 900Project v0.1.0.** All eight installers leave you with an app that exits at startup. [Download v0.1.6 for Windows or Linux](#download). On macOS, [build from source](#build-from-source).

## Download

The current public release is [900Project v0.1.6](https://github.com/900Labs/900Project/releases/tag/v0.1.6) for Windows and Linux. You can edit tasks, complete milestones and finish or reopen a project. Backups and exports now require a new filename to protect earlier copies. PDF reports, project packs and WhatsApp summaries are available in English, French, Spanish, Arabic, Swahili and Hindi.

**Upgrading?** [Copy your whole workspace first](#upgrading-an-existing-workspace). Opening an encrypted workspace from v0.1.1 or earlier upgrades its attachments automatically. The change is one-way. Workspaces already upgraded in v0.1.2 or later skip this conversion.

| Platform | Download |
|---|---|
| Windows x64, downloads WebView2 if needed | [EXE](https://github.com/900Labs/900Project/releases/download/v0.1.6/900Project_0.1.6_x64-setup.exe) or [MSI](https://github.com/900Labs/900Project/releases/download/v0.1.6/900Project_0.1.6_x64_en-US.msi) |
| Windows x64, offline with WebView2 included | [EXE](https://github.com/900Labs/900Project/releases/download/v0.1.6/900Project_0.1.6_x64-setup-offline-webview2.exe) or [MSI](https://github.com/900Labs/900Project/releases/download/v0.1.6/900Project_0.1.6_x64_en-US-offline-webview2.msi) |
| Debian or Ubuntu x64 | [DEB](https://github.com/900Labs/900Project/releases/download/v0.1.6/900Project_0.1.6_amd64.deb) |
| Fedora x64 | [RPM](https://github.com/900Labs/900Project/releases/download/v0.1.6/900Project-0.1.6-1.x86_64.rpm) |
| Portable Linux x64 | [AppImage](https://github.com/900Labs/900Project/releases/download/v0.1.6/900Project_0.1.6_amd64.AppImage) |

The [release index](https://github.com/900Labs/900Project/releases/download/v0.1.6/release-index.json) lists SHA-256 checksums for all seven packages. The installers are unsigned, so your system may show a warning. Install updates manually. The in-app updater is disabled. There is no macOS installer in this release.

- For **Windows**, choose the standard EXE for a typical installation. Choose an offline package if you need WebView2 included. First-time setup on a disconnected PC without WebView2 remains untested. Keep workspaces and backups on a local drive.
- **Linux** packages require glibc 2.38 or newer. We tested the DEB and AppImage on Ubuntu 24.04 and the RPM in a Fedora 43 container. To run the AppImage, open a terminal in the download folder. Run `chmod +x 900Project_0.1.6_amd64.AppImage`, then `./900Project_0.1.6_amd64.AppImage`.

### Upgrading an existing workspace

1. **Quit 900Project everywhere.** Copy the whole workspace folder to a separate, protected location. Keep the database, its matching attachment folder (for example, `Team.sqlite` and `Team.sqlite.attachments`) and any SQLite journal files together. A v0.1.0 in-app backup alone omits attachments.
2. **Keep the copy untouched.** If coming from v0.1.1 or earlier with an encrypted workspace, allow space for both versions of the files. To go back to v0.1.1 after conversion, restore the untouched copy separately.
3. **Install v0.1.6.** On Windows, use the same installer type as before (EXE or MSI). Open the original workspace with your usual passphrase and PIN if enabled. If conversion stops, keep the database and attachment folder together. Reopen the workspace with the version that started the conversion to resume it.
4. **Test a new backup.** Select **Run integrity audit** and preview several attachments. Use **Back up workspace** to save a backup to a new location. The reported size counts the database alone. Select **Check this backup**. Enter the passphrase and PIN if required, then select **Verify backup**. [Test a restore](#check-and-restore-a-backup) before relying on the copy.

### Check and restore a backup

1. Keep the backup database and its matching `.attachments` folder together on a local drive. Close any running copy of 900Project that has the backup open.
2. Select **Restore a backup** at startup or from an unlocked workspace. Choose the backup database. For an encrypted backup, select **Encrypted backup** and enter its original passphrase. If you used a PIN, enter the one in effect when you made the backup.
3. Select **Verify backup**. Review the project, task and attachment totals. You can stop here. If the check fails, keep the files intact and follow the [recovery guide](docs/architecture/backup-export-import-and-merge.md#guided-recovery).
4. To recover a copy, choose an unused filename in an existing local folder and select **Restore to new location**. Leave room for temporary files on the system drive and for the new workspace at the destination.
5. Select **Open restored workspace** when you are ready to switch. Check your projects and preview a few attachments before relying on the copy.

**Backup reminders** default to weekly. You can choose daily, every 30 days or off for each workspace. Backups are manual. If you upgrade from a version before v0.1.4, you may see a reminder soon because those versions did not record the last backup date.

## What you can do

- Start from a template or plan your own tasks, subtasks, milestones, recurring work and dependencies.
- Switch between list, Kanban, Gantt and calendar views. See which tasks determine the finish date.
- Assign work, track time and compare actual spending with budgets and donor allocations.
- Export reports as CSV or PDF, or put together a PDF pack for the whole project.
- Exchange `.900proj` files with teammates and review conflicting edits when you import a project. There is no live sync.
- Use regional date, duration and currency formats, with right-to-left screens and reports in Arabic. Changing currency does not apply an exchange rate.

## First steps

Choose an unused filename in a local folder when creating a workspace, saving a backup or exporting. 900Project checks a database before opening it and protects files already at the destination. Make and verify a backup before deleting projects or tasks.

Choose a language in the sidebar before you open a workspace. In an open workspace, save your choice in **Settings** to use it for future sessions and PDF exports. The WhatsApp preview follows the language on screen. Names and descriptions stay as you entered them.

1. Under **Create workspace**, select **Browse** and choose a new file in a local folder. For encryption, select **Encrypt with SQLCipher** and enter a passphrase. Select **Create**. The passphrase opens the file. An optional workspace PIN locks the app separately.
2. Under **Create project**, enter *Clinic renovation*, choose **Blank** and select **Add project**. Blank starts with no sample tasks or milestones. Selecting a template shows how many starter items it will add.
3. Under **Create task**, enter *Order paint*. Expand **More options** to set a due date or assign the task. Select **Add task**. Repeat for *Paint the waiting room* with a later due date. Switch to **Gantt** to see both tasks on the schedule.
4. Select **Export project PDF pack** to share a report. To keep a restorable copy of your work, use **Back up workspace** and keep the database and its matching `.attachments` folder together.

**Show in folder** locates the open workspace. Use **View tasks** to return to the task board or **Project tools** to jump to settings, reports and backups. Expand **Workspace files** to open or create another workspace.

### Find and share work

- Search for *paint* and press Enter. Add a status or assignee to narrow the results. **Search matches** counts text matches, while **Matching tasks** counts tasks that meet every filter. Remove one filter or choose **Reset all**.
- Switch between **Kanban**, **List**, **Gantt** and **Calendar** without losing the filters. Dated milestones stay visible. In an empty month, jump to the previous or next month with scheduled work.
- Select a task and choose **Start**. The **Timer** shortcut takes you back to the original task’s clock, even in another project. Choose **Stop** to save the time and note.
- Check the saved location after exporting a PDF, CSV or project bundle. Use **Copy summary** to put the WhatsApp preview on the clipboard, then paste it where you want to share it. After importing another project, choose **Open imported project** to switch to it.

### Finish a project

1. In **List** or **Kanban**, select **Edit task**. Change the details or set **Status** directly to **Done**, then select **Save changes**. Either date can be blank. A due date can match the start date or come later.
2. Go to **Project tools** → **Milestones** and select **Complete milestone** for each finished item. Stop any running or paused timer for this project.
3. Go to **Project tools** → **Project roster**. Separate progress bars show completed tasks and milestones. Choose **Unfinished tasks** to reveal the remaining work, even if a filter hid it. Select **Complete project**, check the project name in the dialog and select **Complete project** again. **Archive** is a separate action.
4. Choose **Reopen project** to resume work. Finished tasks and milestones stay done until you change them. Recurring tasks pause while the project is complete. Reopening can add missed occurrences. To stop a rule first, use **Project tools** → **Recurring tasks**.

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
