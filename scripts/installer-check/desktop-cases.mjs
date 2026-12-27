import { strict as assert } from "node:assert";
import { createHash, randomBytes, randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const stableReleaseVersion = /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/;
const versionOrder = (left, right) => left.localeCompare(right, "en", { numeric: true });
const projectName = "Synthetic QA | Återställning | خطة المشروع | परियोजना योजना";
const projectDescription = "Crème brûlée. مرحبا بالعالم. नमस्ते दुनिया.";
const taskTitle = "Vérifier le café | Revisión | Kazi | اختبار المهمة | कार्य की जाँच";
const taskDescription = "Synthetic schedule with French, Arabic and Hindi text.";
const fileName = "sample.txt";
const text = "900Project synthetic attachment\r\nÅterställning | مرحبا | नमस्ते\r\n";
const plaintext = Buffer.from(text);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const attachmentHash = sha256(plaintext);
const sqliteHeader = Buffer.from("SQLite format 3\0");
const ciphertextHeader = Buffer.from("900ATT01");

function sameFile(actual, expected) {
  assert.equal(fs.realpathSync(actual), fs.realpathSync(expected));
}

function assertDatabaseFormat(file, encrypted) {
  const bytes = fs.readFileSync(file);
  assert.ok(bytes.length > 0);
  assert.equal(bytes.subarray(0, sqliteHeader.length).equals(sqliteHeader), !encrypted);
}

function sidecar(dbPath) {
  return `${dbPath}.attachments`;
}

function blobAt(dbPath, store) {
  return path.join(sidecar(dbPath), store, attachmentHash.slice(0, 2), attachmentHash);
}

function assertSidecar(dbPath, encrypted, reportedFile) {
  const legacy = blobAt(dbPath, "blobs");
  let stored = legacy;
  if (encrypted) {
    const stores = fs.readdirSync(sidecar(dbPath), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.startsWith("encrypted-blobs-"));
    assert.equal(stores.length, 1);
    stored = blobAt(dbPath, stores[0].name);
    assert.ok(!fs.existsSync(legacy));
  }
  if (reportedFile) sameFile(reportedFile, stored);
  const bytes = fs.readFileSync(stored);
  if (encrypted) {
    assert.ok(bytes.subarray(0, ciphertextHeader.length).equals(ciphertextHeader));
    assert.ok(bytes.length > plaintext.length);
    assert.ok(!bytes.includes(plaintext));
    assert.notEqual(sha256(bytes), attachmentHash);
  } else {
    assert.ok(bytes.equals(plaintext));
    assert.equal(sha256(bytes), attachmentHash);
  }
}

function workspace(workspacePath, fixture) {
  return { workspace_path: workspacePath, encrypted: fixture.encrypted, passphrase: fixture.passphrase };
}

async function seed(caseRoot, encrypted, encryptSidecar, request) {
  fs.mkdirSync(caseRoot);
  const originalDir = path.join(caseRoot, "original");
  fs.mkdirSync(originalDir);
  const original = path.join(originalDir, "workspace.sqlite");
  const fixture = {
    encrypted,
    passphrase: encrypted ? randomBytes(24).toString("hex") : null,
    pin: String(randomInt(100_000, 1_000_000)),
  };
  const status = await request("workspace_create", workspace(original, fixture));
  assert.equal(status.encrypted, encrypted);
  sameFile(status.workspace_path, original);
  assert.ok(status.device_id);
  fixture.device = status.device_id;
  const project = await request("project_create", { name: projectName, description: projectDescription });
  fixture.project = project.id;
  const task = await request("task_create", {
    project_id: project.id,
    title: taskTitle,
    description: taskDescription,
    status: "todo",
    start_date: "2026-06-10",
    due_date: "2026-06-12",
  });
  fixture.task = task.id;
  const source = path.join(caseRoot, fileName);
  fs.writeFileSync(source, plaintext, { flag: "wx" });
  try {
    const attachment = await request("attachment_create", {
      project_id: project.id, task_id: task.id, source_path: source, file_name: fileName,
    });
    fixture.attachment = attachment.id;
    assert.equal(attachment.sha256, attachmentHash);
    assertSidecar(original, encryptSidecar, attachment.storage_path);
  } finally {
    fs.unlinkSync(source);
  }
  const lock = await request("app_lock_configure", { enabled: true, pin: fixture.pin, current_pin: null });
  assert.equal(lock.enabled, true);
  assert.equal(lock.locked, true);
  assertDatabaseFormat(original, encrypted);
  return fixture;
}

function matchesNativeError(pattern) {
  return (error) => pattern.test(typeof error === "string" ? error : error?.message ?? "");
}

async function openAndVerify(target, fixture, invoke, request) {
  if (fixture.encrypted) {
    const activeBefore = await invoke("workspace_status");
    const wrong = randomBytes(24).toString("hex");
    await assert.rejects(
      request("workspace_open", { ...workspace(target, fixture), passphrase: wrong }),
      matchesNativeError(/^workspace_unreadable$|file is not a database|database disk image is malformed/i),
    );
    const activeAfter = await invoke("workspace_status");
    assert.equal(activeAfter.workspace_path, activeBefore.workspace_path);
  }
  const status = await request("workspace_open", workspace(target, fixture));
  assert.equal(status.encrypted, fixture.encrypted);
  sameFile(status.workspace_path, target);
  assert.equal(status.device_id, fixture.device);
  assert.equal(status.project_count, 1);
  assert.equal(status.task_count, 1);
  assertDatabaseFormat(target, fixture.encrypted);

  const locked = await invoke("app_lock_status");
  assert.equal(locked.enabled, true);
  assert.equal(locked.locked, true);
  const entered = Number(fixture.pin);
  const differentPin = entered === 999_999 ? "100000" : String(entered + 1);
  await assert.rejects(
    request("app_lock_unlock", { pin: differentPin }), matchesNativeError(/^pin_incorrect$|incorrect workspace pin/i),
  );
  assert.equal((await invoke("app_lock_status")).locked, true);
  const unlocked = await request("app_lock_unlock", { pin: fixture.pin });
  assert.equal(unlocked.locked, false);

  const projects = await invoke("project_list");
  assert.equal(projects.length, 1);
  const [project] = projects;
  assert.equal(project.id, fixture.project);
  assert.equal(project.name, projectName);
  assert.equal(project.description, projectDescription);
  const tasks = await invoke("task_list", { projectId: project.id });
  assert.equal(tasks.length, 1);
  const [task] = tasks;
  assert.equal(task.id, fixture.task);
  assert.equal(task.project_id, project.id);
  assert.equal(task.title, taskTitle);
  assert.equal(task.description, taskDescription);
  assert.equal(task.status, "todo");
  assert.equal(task.start_date, "2026-06-10");
  assert.equal(task.due_date, "2026-06-12");

  const attachments = await invoke("attachment_list", { projectId: project.id });
  assert.equal(attachments.length, 1);
  const [attachment] = attachments;
  assert.equal(attachment.id, fixture.attachment);
  assert.equal(attachment.project_id, project.id);
  assert.equal(attachment.task_id, task.id);
  assert.equal(attachment.file_name, fileName);
  assert.equal(attachment.byte_size, plaintext.length);
  assert.equal(attachment.sha256, attachmentHash);
  assertSidecar(target, fixture.encrypted, attachment.storage_path);
  const preview = await invoke("attachment_preview", { attachmentId: attachment.id });
  assert.equal(preview.kind, "text");
  assert.equal(preview.text_content, text);
  assert.equal(preview.byte_size, plaintext.length);
  assert.equal(preview.truncated, false);
  assert.equal(sha256(Buffer.from(preview.text_content)), attachmentHash);
  const audit = await invoke("workspace_integrity_audit");
  assert.equal(audit.healthy, true);
  assert.equal(audit.total_findings, 0);
}

function treeDigest(directory) {
  const digest = createHash("sha256");
  const visit = (relative) => {
    const absolute = path.join(directory, relative);
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const child = path.join(relative, entry.name);
      digest.update(JSON.stringify([child, entry.isDirectory() ? "directory" : "file"]));
      if (entry.isDirectory()) visit(child);
      else {
        assert.ok(entry.isFile());
        digest.update(fs.readFileSync(path.join(directory, child)));
      }
    }
  };
  visit("");
  return digest.digest("hex");
}

export async function createPredecessorBackup(candidate, previous, caseRoot, fixture, request) {
  if (versionOrder(candidate, "0.1.4") < 0) return null;
  const directory = path.join(caseRoot, "predecessor-backup");
  fs.mkdirSync(directory);
  const backup = path.join(directory, "backup.sqlite");
  await request("app_lock_unlock", { pin: fixture.pin });
  const artifact = await request("workspace_backup", { output_path: backup });
  sameFile(artifact.path, backup);
  assert.ok(fs.statSync(backup).size > 0);
  // v0.1.1 reports an inaccurate byte count and still stores encrypted workspace attachments in plaintext.
  if (previous !== "0.1.1") assertArtifact(artifact, backup);
  assertDatabaseFormat(backup, fixture.encrypted);
  assertSidecar(backup, fixture.encrypted && previous !== "0.1.1");
  return treeDigest(directory);
}

export async function guidedRecovery(version, candidate, backup, output, fixture, invoke, request) {
  if (version !== candidate || versionOrder(candidate, "0.1.4") < 0) return false;

  assert.ok(!fs.existsSync(output) && !fs.existsSync(sidecar(output)));
  const active = await invoke("workspace_status");
  const input = {
    backup_path: backup, encrypted: fixture.encrypted,
    passphrase: fixture.passphrase, pin: fixture.pin,
  };
  const check = (result) => {
    assert.equal(result.project_count, 1);
    assert.equal(result.task_count, 1);
    assert.equal(result.attachment_count, 1);
    assert.equal(result.attachment_bytes, plaintext.length);
    assert.equal(result.encrypted, fixture.encrypted);
    assert.equal(typeof result.fingerprint, "string");
    assert.ok(result.fingerprint.length > 0);
  };
  const verified = await request("workspace_backup_verify", input);
  check(verified);
  assert.equal((await invoke("workspace_status")).workspace_path, active.workspace_path);
  const restored = await request("workspace_backup_restore", {
    ...input, output_path: output, fingerprint: verified.fingerprint,
  });
  check(restored);
  assert.equal(restored.fingerprint, verified.fingerprint);
  assert.equal((await invoke("workspace_status")).workspace_path, active.workspace_path);
  assertDatabaseFormat(output, fixture.encrypted);
  assertSidecar(output, fixture.encrypted);
  return true;
}

function assertArtifact(artifact, output) {
  sameFile(artifact.path, output);
  const actual = fs.statSync(output);
  assert.ok(actual.isFile() && actual.size > 0);
  assert.equal(artifact.bytes_written, actual.size);
}

function assertPdf(file, fixture, runner) {
  const raw = fs.readFileSync(file);
  const contents = raw.toString("latin1");
  assert.ok(contents.startsWith("%PDF-1.7"));
  assert.match(contents, /\/Type\s*\/Catalog\b/);
  assert.match(contents, /\/Type\s*\/Pages\b/);
  assert.ok((contents.match(/\/ToUnicode\b/g) ?? []).length >= 3);
  assert.ok((contents.match(/\/FontFile[23]?\b/g) ?? []).length >= 3);
  const end = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(contents);
  assert.ok(end);
  assert.equal(contents.slice(Number(end[1]), Number(end[1]) + 4), "xref");
  assert.ok(!raw.includes(Buffer.from(runner)));
  if (fixture.passphrase) assert.ok(!raw.includes(Buffer.from(fixture.passphrase)));
  return (contents.match(/\/Type\s*\/Page\b/g) ?? []).length;
}

async function exportPdfs(caseRoot, fixture, runner, request) {
  const report = path.join(caseRoot, "report.pdf");
  const pack = path.join(caseRoot, "pack.pdf");
  const payload = (outputPath) => ({ project_id: fixture.project, output_path: outputPath });
  assertArtifact(await request("report_project_pdf_export", payload(report)), report);
  assertArtifact(await request("export_project_pdf", payload(pack)), pack);
  const reportPages = assertPdf(report, fixture, runner);
  const packPages = assertPdf(pack, fixture, runner);
  assert.ok(reportPages >= 2 && packPages >= reportPages + 3);
  return { report, pack };
}

async function renderPaginationFixture(suite, runner, request) {
  const folder = path.join(suite, "pagination");
  fs.mkdirSync(folder);
  await request("workspace_create", {
    workspace_path: path.join(folder, "pagination.sqlite"), encrypted: false, passphrase: null,
  });
  const project = await request("project_create", {
    name: "A deliberately long synthetic portfolio name | Återställning och uppföljning | خطة المشروع ومراجعة النتيجة | परियोजना योजना और कार्य निरीक्षण | Revisión del calendario",
    description: projectDescription,
  });
  const shortOwner = await request("team_member_create", { name: "QA Owner" });
  const longOwner = await request("team_member_create", {
    name: "Synthetic owner | Révision du café | مسؤول المهمة | कार्य निरीक्षक",
  });
  const longTask = "Vérifier le café et la livraison | Revisión de coordinación | Kazi ya ratiba | اختبار المهمة ومراجعة النتيجة | कार्य की जाँच और निरीक्षण";
  for (let n = 0; n < 72; n++) {
    const prefix = "QA-" + String(n + 1).padStart(3, "0");
    const title = ["Short task", taskTitle, "Short task", longTask][n % 4];
    await request("task_create", {
      project_id: project.id, title: prefix + " " + title,
      status: ["backlog", "todo", "in_progress", "review", "done"][n % 5],
      priority: "medium", estimated_minutes: 60 + n,
      start_date: "2026-12-" + (12 + n % 7), due_date: "2026-12-" + (19 + n % 7),
      assignee_id: (n % 4 < 2 ? shortOwner : longOwner).id,
    });
  }
  return exportPdfs(folder, { project: project.id }, runner, request);
}

export async function runCases(version, invoke) {
  let phase = "configuration";
  try {
    const {
      RUNNER_TEMP: runner, NEW_VERSION: candidate, OLD_VERSION: previous = "",
      INSTALL_MODE: mode, VARIANT: variant, SIGN_UPDATER: signUpdater, OLD_SIGN_UPDATER: oldSignUpdater,
    } = process.env;
    assert.ok(path.isAbsolute(runner ?? ""));
    assert.ok(["fresh", "upgrade", "legacy"].includes(mode));
    assert.ok(["linux", "windows-online", "windows-offline"].includes(variant));
    assert.ok(signUpdater === "true" || signUpdater === "false");
    assert.ok(oldSignUpdater === "true" || oldSignUpdater === "false");
    assert.ok(stableReleaseVersion.test(candidate) && candidate.trim() === candidate);
    assert.ok(versionOrder(candidate, "0.1.2") >= 0);

    // The v0.1.0 installer can test replacement. Workspace checks start in the candidate.
    const upgrade = mode === "upgrade";
    if (upgrade) {
      assert.ok(stableReleaseVersion.test(previous) && previous.trim() === previous);
      assert.ok(versionOrder(previous, "0.1.1") >= 0);
      assert.ok(versionOrder(candidate, previous) > 0);
    } else {
      assert.equal(previous, mode === "legacy" ? "0.1.0" : "");
    }
    const baseline = upgrade && version === previous;
    assert.ok(version === candidate || baseline);
    const encryptedSidecarBeforeOpen = !upgrade || previous !== "0.1.1";
    const request = (name, data) => invoke(name, { request: data });
    const suite = path.join(runner, "900project-native-workspaces", mode);
    fs.mkdirSync(suite, { recursive: true });

    phase = "app-version";
    const updater = await invoke("updater_status");
    assert.equal(updater.current_version, version);
    const installedSignUpdater = baseline ? oldSignUpdater : signUpdater;
    const expectedUpdater = installedSignUpdater === "true" && variant !== "windows-offline";
    assert.equal(updater.enabled, expectedUpdater);
    console.log(`PASS: installed app reports v${version} with the updater ${expectedUpdater ? "enabled" : "disabled"}`);

    let proofPair;
    for (const encrypted of [false, true]) {
      const kind = encrypted ? "encrypted" : "plain";
      const caseRoot = path.join(suite, kind);
      const reference = path.join(caseRoot, "expected.json");
      const originalDir = path.join(caseRoot, "original");
      const original = path.join(originalDir, "workspace.sqlite");

      phase = `${kind}-fixture`;
      if (baseline) {
        const fixture = await seed(caseRoot, encrypted, encrypted && encryptedSidecarBeforeOpen, request);
        fixture.predecessorBackupDigest = await createPredecessorBackup(candidate, previous, caseRoot, fixture, request);
        fs.writeFileSync(reference, JSON.stringify(fixture), { flag: "wx" });
        console.log(`PASS: v${version} created a PIN-protected ${kind} workspace`);
        continue;
      }

      const fixture = upgrade
        ? JSON.parse(fs.readFileSync(reference, "utf8"))
        : await seed(caseRoot, encrypted, encrypted, request);
      assert.equal(fixture.encrypted, encrypted);
      assertSidecar(original, encrypted && encryptedSidecarBeforeOpen);

      const scratch = { workspace_path: path.join(caseRoot, "scratch.sqlite"), encrypted: false, passphrase: null };
      await request("workspace_create", scratch);
      if (upgrade && versionOrder(candidate, "0.1.4") >= 0) {
        phase = `${kind}-predecessor-recovery`;
        const predecessorDir = path.join(caseRoot, "predecessor-backup");
        const predecessorBackup = path.join(predecessorDir, "backup.sqlite");
        const predecessorRestored = path.join(caseRoot, "predecessor-restored.sqlite");
        assert.equal(treeDigest(predecessorDir), fixture.predecessorBackupDigest);
        await guidedRecovery(version, candidate, predecessorBackup, predecessorRestored, fixture, invoke, request);
        assert.equal(treeDigest(predecessorDir), fixture.predecessorBackupDigest);
        fs.renameSync(predecessorDir, path.join(caseRoot, "predecessor-backup-offline"));
        await openAndVerify(predecessorRestored, fixture, invoke, request);
        console.log(`PASS: v${version} verified and restored the untouched ${kind} backup from v${previous}`);
      }
      phase = `${kind}-open-and-preview`;
      await openAndVerify(original, fixture, invoke, request);

      phase = `${kind}-backup-size`;
      const backupDir = path.join(caseRoot, "backup");
      fs.mkdirSync(backupDir);
      const backup = path.join(backupDir, "backup.sqlite");
      for (const output of [backup, path.join(backupDir, "backup-second.sqlite")]) {
        const artifact = await request("workspace_backup", { output_path: output });
        assertArtifact(artifact, output);
        assertDatabaseFormat(output, encrypted);
        assertSidecar(output, encrypted);
      }
      if (versionOrder(version, "0.1.6") >= 0) {
        phase = `${kind}-backup-collision`;
        const before = treeDigest(backupDir);
        await assert.rejects(
          request("workspace_backup", { output_path: backup }),
          matchesNativeError(/^file_exists$/),
        );
        assert.equal(treeDigest(backupDir), before);
      }

      phase = `${kind}-standalone-backup`;
      await request("workspace_open", scratch);
      fs.renameSync(originalDir, path.join(caseRoot, "original-offline"));
      assert.ok(!fs.existsSync(original) && !fs.existsSync(sidecar(original)));
      await openAndVerify(backup, fixture, invoke, request);

      phase = `${kind}-relocated-restore`;
      await request("workspace_open", scratch);
      const restoreDir = path.join(caseRoot, "restore");
      fs.mkdirSync(restoreDir);
      const restored = path.join(restoreDir, "relocated.sqlite");
      fs.copyFileSync(backup, restored, fs.constants.COPYFILE_EXCL);
      fs.cpSync(sidecar(backup), sidecar(restored), { recursive: true, errorOnExist: true, force: false });
      fs.renameSync(backupDir, path.join(caseRoot, "backup-offline"));
      assert.ok(!fs.existsSync(backup) && !fs.existsSync(sidecar(backup)));
      await openAndVerify(restored, fixture, invoke, request);
      console.log(`PASS: v${version} verified the ${kind} workspace, exact backup size and offline restore`);

      phase = `${kind}-guided-recovery`;
      const guided = path.join(restoreDir, "guided.sqlite");
      const offlineBackupDir = path.join(caseRoot, "backup-offline");
      if (await guidedRecovery(version, candidate, path.join(offlineBackupDir, "backup.sqlite"), guided, fixture, invoke, request)) {
        fs.renameSync(offlineBackupDir, path.join(caseRoot, "backup-offline-final"));
        await openAndVerify(guided, fixture, invoke, request);
        console.log(`PASS: v${version} verified and restored the ${kind} backup through guided recovery`);
      }

      phase = `${kind}-multilingual-pdf`;
      const pdfs = await exportPdfs(caseRoot, fixture, runner, request);
      if (encrypted) proofPair = pdfs;
      if (upgrade) fs.unlinkSync(reference);
      console.log(`PASS: v${version} exported both multilingual PDF modes from the ${kind} restore`);
    }

    if (version === candidate) {
      phase = "pagination";
      const longPair = await renderPaginationFixture(suite, runner, request);
      phase = "pdf-proof-pair";
      const proofs = path.join(runner, "proofs");
      fs.mkdirSync(proofs, { recursive: true });
      fs.copyFileSync(proofPair.report, path.join(proofs, "report.pdf"), fs.constants.COPYFILE_EXCL);
      fs.copyFileSync(proofPair.pack, path.join(proofs, "pack.pdf"), fs.constants.COPYFILE_EXCL);
      fs.copyFileSync(longPair.report, path.join(proofs, "long-report.pdf"), fs.constants.COPYFILE_EXCL);
      fs.copyFileSync(longPair.pack, path.join(proofs, "long-pack.pdf"), fs.constants.COPYFILE_EXCL);
      console.log("PASS: synthetic report and pack PDF proofs are ready");
    }
  } catch {
    // Runner logs are public. Keep machine paths, native errors and fixture values out of them.
    throw new Error(`native-workspace-${phase}`);
  }
}
