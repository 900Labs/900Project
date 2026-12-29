import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomInt } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { baselines, installerMatrix } from "../installer-check/plan.mjs";
import { createPredecessorBackup, guidedRecovery } from "../installer-check/desktop-cases.mjs";
import { verifyStaged } from "../installer-check/packages.mjs";
import { parseWorkflowYaml } from "./workflow-yaml.js";

test("the public replay runs each of seven packages fresh, over the broken build and over the migration baseline", () => {
  for (const version of ["0.1.2", "0.1.3", "0.1.4", "0.1.5", "0.1.6"]) {
    const tag = "v" + version;
    const { include } = installerMatrix(tag, tag, true);
    assert.equal(include.length, 21);
    assert.equal(new Set(include.map(row => row.id)).size, 21);
    for (const [mode, oldVersion] of [["fresh", ""], ["legacy", "0.1.0"], ["upgrade", "0.1.1"]]) {
      const rows = include.filter(row => row.mode === mode);
      assert.deepEqual(rows.map(row => row.file).sort(), Object.keys(baselines[version].hashes).sort());
      assert.equal(rows.filter(row => row.os === "windows-2022").length, 4);
      for (const row of rows) {
        assert.equal(row.oldVersion, oldVersion);
        assert.equal(row.oldFile, oldVersion ? row.file.replace(row.version, oldVersion) : "");
        assert.equal(row.replaySigned, false);
      }
    }
  }
});

test("a future candidate also upgrades the last stable release with matching package and variant", () => {
  for (const latest of ["0.1.2", "0.1.3", "0.1.4", "0.1.5", "0.1.6"]) {
    const { include } = installerMatrix("v0.1.10", "v" + latest);
    assert.equal(include.length, 28);
    assert.equal(new Set(include.map(row => row.id)).size, 28);
    const recent = include.filter(row => row.oldVersion === latest);
    assert.deepEqual(recent.map(row => row.oldFile).sort(), Object.keys(baselines[latest].hashes).sort());
    for (const row of recent) {
      assert.equal(row.mode, "upgrade");
      assert.equal(row.id.endsWith("-upgrade"), true);
      assert.equal(row.oldSigned, false);
      assert.ok(row.file.includes("0.1.10"));
      assert.equal(row.file, row.oldFile.replace(latest, "0.1.10"));
      assert.equal(row.file.includes("-offline-webview2"), row.variant === "windows-offline");
    }
  }
});

test("invalid tags, downgrades and missing baseline pins cannot start an installer job", () => {
  for (const tag of ["", "v1.0.0/extra", "v1.0.0\n", "v0.1.1", "v0.01.3", "v0.1.3-beta"]) {
    assert.throws(() => installerMatrix(tag, "v0.1.2"));
  }
  assert.throws(() => installerMatrix("v500.0.0", "v499.0.0"), /Pin all seven/);
});

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-installer-"));
  t.after(() => fs.rmSync(root, { force: true, recursive: true }));
  const rows = installerMatrix("v0.1.3", "v0.1.2").include.filter(
    row => row.mode === "fresh" && row.variant === "windows-offline"
  );
  const manifest = {
    release_tag: "v0.1.3", variant: "windows-offline", platform: "windows",
    windows_flavor: "offline-webview2", include_updater_artifacts: false,
    artifacts: rows.map(({ file, variant }) => {
      const bytes = Buffer.from("synthetic " + file);
      fs.writeFileSync(path.join(root, file), bytes);
      return {
        staged_file_name: file, variant, platform: "windows", windows_flavor: "offline-webview2",
        kind: "standard-bundle", size_bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex")
      };
    })
  };
  const write = data => fs.writeFileSync(path.join(root, "release-manifest.json"), JSON.stringify(data));
  write(manifest);
  return { root, manifest, write, entry: rows[0] };
}

test("the staged installer must match the manifest bytes, size and signing mode", async t => {
  const { root, entry, write, manifest } = fixture(t);
  const file = path.join(root, entry.file);
  assert.equal(await verifyStaged(root, entry, true), file); // Offline stays unsigned.
  write({ ...manifest, include_updater_artifacts: true });
  await assert.rejects(verifyStaged(root, entry, true));
  write(manifest);
  fs.writeFileSync(file, Buffer.alloc(manifest.artifacts[0].size_bytes));
  await assert.rejects(verifyStaged(root, entry, false), /digest/);
  fs.truncateSync(file, 3);
  await assert.rejects(verifyStaged(root, entry, false), /size/);
});

test("wrong releases, variants, incomplete or extra package sets and substituted files fail closed", async t => {
  const { root, entry, manifest, write } = fixture(t);
  const [first, second] = manifest.artifacts;
  for (const change of [
    { release_tag: "v0.1.2" }, { variant: "windows-online" }, { windows_flavor: "online" },
    { artifacts: [first] }, { artifacts: [first, second, first] },
    { artifacts: [{ ...first, variant: "windows-online" }, second] },
    { artifacts: [{ ...first, staged_file_name: "../unexpected" }, second] }
  ]) {
    write({ ...manifest, ...change });
    await assert.rejects(verifyStaged(root, entry, false));
  }
  write(manifest);
  const file = path.join(root, entry.file);
  fs.renameSync(file, file + ".other");
  await assert.rejects(verifyStaged(root, entry, false));
  if (process.platform !== "win32") {
    fs.symlinkSync(file + ".other", file);
    await assert.rejects(verifyStaged(root, entry, false), /regular installer/);
  }
});

test("release depends on a read-only installer workflow before any draft write", () => {
  const workflow = name => parseWorkflowYaml(fs.readFileSync(".github/workflows/" + name + ".yml", "utf8"));
  const release = workflow("release").jobs;
  const gate = release["verify-installers"];
  assert.equal(gate.needs, "desktop-build");
  assert.equal(gate.uses, "./.github/workflows/verify-installers.yml");
  assert.deepEqual(gate.permissions, { contents: "read" });
  assert.equal(gate.if, undefined);
  assert.equal(gate.secrets, undefined);
  assert.ok(release["publish-release"].needs.includes("verify-installers"));
  assert.equal(release["publish-release"].if, "${{ inputs.publish_release }}");
  const checks = workflow("verify-installers");
  assert.deepEqual(checks.permissions, { contents: "read" });
  assert.deepEqual(Object.keys(checks.on).sort(), ["pull_request", "workflow_call"]);
  const job = checks.jobs.verify;
  assert.equal(job.needs, "plan");
  assert.equal(job.strategy["fail-fast"], false);
  assert.equal(job["continue-on-error"], undefined);
  const download = job.steps.find(step => step.uses?.startsWith("actions/download-artifact@"));
  assert.equal(download.if, "github.event_name != 'pull_request'");
  assert.equal(download.with["run-id"], undefined);
  assert.equal(download.with.repository, undefined);
  assert.equal(download.with.name, "900project-${{ matrix.variant }}-${{ inputs.release_tag }}");
  assert.equal(job.steps.filter(step => step.run?.includes("verify_pdfs.py")).length, 2);
  assert.ok(job.steps.every(step => !step.uses?.startsWith("actions/upload-artifact@")));
  assert.ok(job.steps.every(step => !step["continue-on-error"]));
});

test("Fedora OS metadata cannot overwrite the release variant passed to the desktop checks",
  { skip: process.platform === "win32" }, () => {
    // Exercise just the OS probe, without starting an installer, VM or container.
    const script = fs.readFileSync("scripts/installer-check/linux.sh", "utf8");
    const probe = script.split("\n").find(line => line.includes("source /etc/os-release"));
    assert.ok(probe);
    const output = execFileSync("bash", ["-eu", "-c", [
      'source() { ID=fedora; VERSION_ID=43; VARIANT="Container Image"; }',
      "VARIANT=linux",
      probe,
      'echo "$VARIANT ${distribution:-}"'
    ].join("\n")], { encoding: "utf8" });
    assert.equal(output.trim(), "linux fedora:43");
  });

test("guided recovery uses verified fingerprints for new candidates and leaves the active workspace alone", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-recovery-"));
  t.after(() => fs.rmSync(root, { force: true, recursive: true }));
  const text = "900Project synthetic attachment\r\nÅterställning | مرحبا | नमस्ते\r\n";
  const bytes = Buffer.from(text);
  const hash = createHash("sha256").update(bytes).digest("hex");
  for (const encrypted of [false, true]) {
    const backup = path.join(root, `backup-${encrypted}.sqlite`);
    const output = path.join(root, `restored-${encrypted}.sqlite`);
    const fixture = { encrypted, passphrase: encrypted ? randomBytes(24).toString("hex") : null, pin: String(randomInt(100_000, 1_000_000)) };
    const calls = [];
    const summary = { project_count: 1, task_count: 1, attachment_count: 1,
      attachment_bytes: bytes.length, encrypted, fingerprint: "synthetic-fingerprint" };
    const invoke = async name => {
      assert.equal(name, "workspace_status");
      return { workspace_path: "active-synthetic-workspace" };
    };
    const request = async (name, data) => {
      calls.push({ name, data });
      if (name === "workspace_backup_restore") {
        fs.writeFileSync(output, encrypted ? "encrypted database" : "SQLite format 3\0synthetic");
        const store = encrypted ? "encrypted-blobs-synthetic" : "blobs";
        const folder = path.join(output + ".attachments", store, hash.slice(0, 2));
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(path.join(folder, hash), encrypted ? Buffer.concat([Buffer.from("900ATT01"), Buffer.alloc(bytes.length + 1)]) : bytes);
      }
      return summary;
    };
    assert.equal(await guidedRecovery("0.1.3", "0.1.3", backup, output, fixture, invoke, request), false);
    assert.equal(await guidedRecovery("0.1.3", "0.1.4", backup, output, fixture, invoke, request), false);
    assert.equal(calls.length, 0);
    assert.equal(await guidedRecovery("0.1.4", "0.1.4", backup, output, fixture, invoke, request), true);
    assert.deepEqual(calls, [
      { name: "workspace_backup_verify", data: { backup_path: backup, ...fixture } },
      { name: "workspace_backup_restore", data: { backup_path: backup, ...fixture, output_path: output, fingerprint: summary.fingerprint } },
    ]);
  }
});

test("guided recovery rejects a changed active workspace and inconsistent verified counts", async () => {
  const fixture = { encrypted: false, passphrase: null, pin: String(randomInt(100_000, 1_000_000)) };
  const summary = { project_count: 1, task_count: 1, attachment_count: 1,
    attachment_bytes: Buffer.byteLength("900Project synthetic attachment\r\nÅterställning | مرحبا | नमस्ते\r\n"),
    encrypted: false, fingerprint: "synthetic-fingerprint" };
  let statusCalls = 0;
  await assert.rejects(guidedRecovery("0.1.4", "0.1.4", "backup", "nonexistent-recovery-output", fixture,
    async () => ({ workspace_path: ++statusCalls === 1 ? "before" : "after" }), async () => summary));
  let requests = 0;
  await assert.rejects(guidedRecovery("0.1.4", "0.1.4", "backup", "nonexistent-recovery-output", fixture,
    async () => ({ workspace_path: "active" }), async () => { requests++; return { ...summary, attachment_count: 0 }; }));
  assert.equal(requests, 1);
});

test("predecessor backup creation preserves public replays and handles v0.1.1 legacy attachment storage", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-predecessor-"));
  t.after(() => fs.rmSync(root, { force: true, recursive: true }));
  const bytes = Buffer.from("900Project synthetic attachment\r\nÅterställning | مرحبا | नमस्ते\r\n");
  const hash = createHash("sha256").update(bytes).digest("hex");
  for (const previous of ["0.1.1", "0.1.2", "0.1.3"]) {
    for (const encrypted of [false, true]) {
      const folder = path.join(root, `${previous}-${encrypted}`);
      fs.mkdirSync(folder);
      const fixture = { encrypted, passphrase: encrypted ? randomBytes(24).toString("hex") : null, pin: String(randomInt(100_000, 1_000_000)) };
      const calls = [];
      const request = async (name, data) => {
        calls.push({ name, data });
        if (name === "app_lock_unlock") return { locked: false };
        assert.equal(name, "workspace_backup");
        fs.writeFileSync(data.output_path, encrypted ? "encrypted database" : "SQLite format 3\0synthetic");
        const store = encrypted && previous !== "0.1.1" ? "encrypted-blobs-synthetic" : "blobs";
        const blobDir = path.join(data.output_path + ".attachments", store, hash.slice(0, 2));
        fs.mkdirSync(blobDir, { recursive: true });
        fs.writeFileSync(path.join(blobDir, hash), encrypted && previous !== "0.1.1"
          ? Buffer.concat([Buffer.from("900ATT01"), Buffer.alloc(bytes.length + 1)]) : bytes);
        return { path: data.output_path, bytes_written: previous === "0.1.1" ? 0 : fs.statSync(data.output_path).size };
      };
      assert.equal(await createPredecessorBackup("0.1.3", previous, folder, fixture, request), null);
      assert.equal(calls.length, 0);
      const digest = await createPredecessorBackup("0.1.4", previous, folder, fixture, request);
      assert.match(digest, /^[0-9a-f]{64}$/);
      assert.deepEqual(calls.map(call => call.name), ["app_lock_unlock", "workspace_backup"]);
      assert.deepEqual(calls[0].data, { pin: fixture.pin });
    }
  }
});
