import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import test from "node:test";

import { listFilesRecursive, sha256File } from "./release-artifacts.js";
import { copySafeFile } from "../public-safe-artifacts.js";
import { prepareReleasePublishDirectory } from "./release-publish-assets.js";
import { writeReleaseEvidenceLedger } from "./release-evidence-ledger.js";
import {
  buildStagedDownloadsFixture,
  withTempDirectory,
  writeFile
} from "./release-test-fixtures.js";
import {
  BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH,
  GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH,
  RELEASE_WITNESS_FILE_NAME,
  buildReleaseWitnessPack,
  writeReleaseWitnessPack
} from "./release-witness-pack.js";

const REPO = "900Labs/900Project";
const FIXED_TIMESTAMP = "2026-07-03T00:00:00.000Z";

function withRepoFixtureDirectory(callback) {
  const rootDirectory = fs.mkdtempSync(path.join(process.cwd(), ".tmp-release-witness-"));
  try {
    callback(rootDirectory);
  } finally {
    fs.rmSync(rootDirectory, { recursive: true, force: true });
  }
}

function writeProcessDocsFixture(rootDirectory) {
  writeFile(path.join(rootDirectory, "docs", "process", "release.md"), "# Release\n");
  writeFile(
    path.join(rootDirectory, "docs", "process", "release-rollback-drill.md"),
    "# Rollback\n"
  );
  writeFile(
    path.join(rootDirectory, "docs", "process", "transfer-fixtures.md"),
    "# Transfer fixtures\n"
  );
}

function prepareWitnessInputs(
  rootDirectory,
  { signUpdater, releaseScope = "all", notes = "", workspaceRoot = rootDirectory } = {}
) {
  if (workspaceRoot === rootDirectory) {
    writeProcessDocsFixture(rootDirectory);
  }

  const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater, releaseScope });
  const assetDirectory = path.join(rootDirectory, "release-publish");

  prepareReleasePublishDirectory({
    downloadsRoot: fixture.downloadsRoot,
    assetDirectory,
    releaseTag: fixture.releaseTag,
    releaseScope,
    repo: REPO,
    signUpdater,
    notes,
    generatedAt: FIXED_TIMESTAMP
  });

  writeReleaseEvidenceLedger({
    downloadsRoot: fixture.downloadsRoot,
    assetDirectory,
    releaseTag: fixture.releaseTag,
    releaseScope,
    repo: REPO,
    signUpdater,
    notes,
    generatedAt: FIXED_TIMESTAMP,
    workflowRunId: "123456",
    workflowRunUrl: `https://github.com/${REPO}/actions/runs/123456`,
    workflowName: "Release",
    workspaceRoot
  });

  return {
    ...fixture,
    assetDirectory,
    ledgerPath: path.join(assetDirectory, "release-evidence-ledger.json")
  };
}

function writeGitHubReleaseSnapshot(rootDirectory, assetDirectory, releaseTag) {
  const snapshotPath = path.join(rootDirectory, "github-release-snapshot.json");
  const assets = listFilesRecursive(assetDirectory)
    .map((absolutePath) => {
      const fileName = path.basename(absolutePath);
      const stats = fs.statSync(absolutePath);

      return {
        name: fileName,
        size: stats.size,
        digest: `sha256:${sha256File(absolutePath)}`,
        content_type: "application/octet-stream",
        browser_download_url: `https://github.com/${REPO}/releases/download/${releaseTag}/${encodeURIComponent(fileName)}`,
        download_count: 0,
        created_at: FIXED_TIMESTAMP,
        updated_at: FIXED_TIMESTAMP
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));

  fs.writeFileSync(
    snapshotPath,
    `${JSON.stringify(
      {
        tag_name: releaseTag,
        name: releaseTag,
        draft: true,
        prerelease: false,
        html_url: `https://github.com/${REPO}/releases/tag/${releaseTag}`,
        created_at: FIXED_TIMESTAMP,
        published_at: null,
        assets
      },
      null,
      2
    )}\n`
  );

  return snapshotPath;
}

function localEvidenceById(witness) {
  return new Map(witness.local_evidence.map((entry) => [entry.id, entry]));
}

function refreshLedgerPointer(rootDirectory, ledgerPath, targetPath) {
  const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  const relativePath = path.relative(rootDirectory, targetPath).split(path.sep).join("/");
  const stats = fs.lstatSync(targetPath);
  const update = (pointer) => {
    if (pointer?.workspace_relative_path === relativePath) {
      pointer.size_bytes = stats.size;
      pointer.sha256 = sha256File(targetPath);
    }
  };
  update(ledger.publish_evidence.release_index);
  update(ledger.publish_evidence.latest_json);
  ledger.publish_evidence.upload_candidates.forEach(update);
  fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

test("writeReleaseWitnessPack builds a public-safe witness folder from local release evidence", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, {
      signUpdater: true,
      notes: "Public release notes"
    });

    const result = writeReleaseWitnessPack({
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd(),
      outputDir: "release-witness"
    });
    const evidence = localEvidenceById(result.witness);

    assert.equal(
      result.outputPath,
      path.join(rootDirectory, "release-witness", RELEASE_WITNESS_FILE_NAME)
    );
    assert.equal(fs.existsSync(result.outputPath), true);
    assert.equal(result.witness.status, "ok");
    assert.equal(result.witness.public_safe, true);
    assert.equal(result.witness.release_tag, fixture.releaseTag);
    assert.equal(result.witness.release_scope, "all");
    assert.equal(result.witness.copied_local_evidence_count, 9);
    assert.equal(result.witness.missing_local_evidence_count, 0);
    assert.equal(result.witness.not_applicable_local_evidence_count, 0);
    assert.equal(result.witness.external_evidence[0].status, "not_provided");
    assert.equal(result.witness.optional_github_release_state.status, "not_provided");
    assert.equal(result.witness.boundary_regression.status, "ok");
    assert.equal(
      result.witness.publish_manifest_delta.release_index_vs_staged_manifests.status,
      "ok"
    );
    assert.equal(
      result.witness.publish_manifest_delta.publish_directory_vs_manifest_inventory.status,
      "ok"
    );
    assert.equal(result.witness.updater_provenance.status, "ok");
    assert.equal(evidence.get("latest_json")?.status, "copied");
    assert.equal(
      evidence.get("release_boundary_report")?.copied_output_relative_path,
      BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH
    );
    assert.equal(
      result.witness.local_publish_inventory.files.some(
        (entry) => entry.file_name === "release-evidence-ledger.json"
      ),
      true
    );
    assert.equal(
      fs.existsSync(path.join(rootDirectory, "release-witness", BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH)),
      true
    );
  });
});

test("the scoped witness records Windows and Linux scope throughout normalized evidence", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    prepareWitnessInputs(rootDirectory, { signUpdater: false, releaseScope });
    const { witness, outputPath } = writeReleaseWitnessPack({
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd(),
      releaseScope
    });

    assert.equal(witness.status, "ok");
    assert.equal(witness.release_scope, releaseScope);
    assert.equal(witness.publish_manifest_delta.release_index_vs_staged_manifests.staged_variant_count, 3);
    assert.equal(witness.publish_manifest_delta.release_index_vs_staged_manifests.release_index_variant_count, 3);
    const entries = localEvidenceById(witness);
    for (const id of ["release_evidence_ledger", "release_index"]) {
      const evidencePath = path.join(path.dirname(outputPath), entries.get(id).copied_output_relative_path);
      assert.equal(JSON.parse(fs.readFileSync(evidencePath, "utf8")).release_scope, releaseScope);
    }
    assert.equal(entries.has("staged_manifest_macos"), false);
    assert.equal(entries.has("staged_manifest_macos_intel"), false);
  });
});

test("the witness defaults missing scope on legacy all-variant evidence to all", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const releaseIndexPath = path.join(fixture.assetDirectory, "release-index.json");
    for (const evidencePath of [fixture.ledgerPath, releaseIndexPath]) {
      const evidence = JSON.parse(fs.readFileSync(evidencePath, "utf8"));
      delete evidence.release_scope;
      fs.writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
    }
    refreshLedgerPointer(rootDirectory, fixture.ledgerPath, releaseIndexPath);

    const { witness } = writeReleaseWitnessPack({
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd()
    });
    assert.equal(witness.status, "ok");
    assert.equal(witness.release_scope, "all");
  });
});

test("the witness rejects invalid scope and scope mismatches in the ledger and index", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false, releaseScope: "windows-linux" });
    const options = { workspaceRoot: rootDirectory, boundaryRepoRoot: process.cwd() };
    assert.throws(() => writeReleaseWitnessPack(options), /ledger scope windows-linux does not match expected release scope all/i);
    assert.throws(() => writeReleaseWitnessPack({ ...options, releaseScope: "macos" }), /unknown release scope/i);

    const releaseIndexPath = path.join(fixture.assetDirectory, "release-index.json");
    const releaseIndex = JSON.parse(fs.readFileSync(releaseIndexPath, "utf8"));
    delete releaseIndex.release_scope;
    fs.writeFileSync(releaseIndexPath, `${JSON.stringify(releaseIndex, null, 2)}\n`);
    refreshLedgerPointer(rootDirectory, fixture.ledgerPath, releaseIndexPath);
    assert.throws(
      () => writeReleaseWitnessPack({ ...options, releaseScope: "windows-linux" }),
      /release-index\.json scope all does not match expected release scope windows-linux/i
    );

    const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    ledger.release_scope = null;
    fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    assert.throws(
      () => writeReleaseWitnessPack({ ...options, releaseScope: "windows-linux" }),
      /unknown release scope/i
    );
  });
});

test("buildReleaseWitnessPack marks missing local release evidence explicitly", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: true });
    const latestPath = path.join(fixture.assetDirectory, "latest.json");
    fs.rmSync(latestPath);
    const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    ledger.publish_evidence.upload_candidates = ledger.publish_evidence.upload_candidates.filter(
      (candidate) => candidate.workspace_relative_path !== path.relative(rootDirectory, latestPath).split(path.sep).join("/")
    );
    fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);

    const witness = buildReleaseWitnessPack({
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd(),
      outputDir: "release-witness"
    });
    const evidence = localEvidenceById(witness);

    assert.equal(witness.status, "warning");
    assert.equal(witness.missing_local_evidence_count, 1);
    assert.equal(evidence.get("latest_json")?.status, "missing");
    assert.match(evidence.get("latest_json")?.missing_reason || "", /latest\.json is expected/);
    assert.equal(
      witness.publish_manifest_delta.publish_directory_vs_manifest_inventory.status,
      "warning"
    );
    assert.equal(
      witness.publish_manifest_delta.publish_directory_vs_manifest_inventory.missing_expected_files.includes(
        "latest.json"
      ),
      true
    );
    assert.equal(witness.updater_provenance.status, "warning");
  });
});

test("buildReleaseWitnessPack rejects output directories inside the publish directory", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: true });

    assert.throws(
      () =>
        buildReleaseWitnessPack({
          workspaceRoot: rootDirectory,
          boundaryRepoRoot: process.cwd(),
          outputDir: path.join(fixture.assetDirectory, "release-witness")
        }),
      /must not live inside the publish directory|input and output must not overlap/
    );
  });
});

test("writeReleaseWitnessPack clears managed output paths on rerun", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const snapshotPath = writeGitHubReleaseSnapshot(
      rootDirectory,
      fixture.assetDirectory,
      fixture.releaseTag
    );
    const rawSnapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
    rawSnapshot.customerEmail = "alice@example.com";
    rawSnapshot.assets[0].internalNotes = "private customer";
    fs.writeFileSync(snapshotPath, `${JSON.stringify(rawSnapshot, null, 2)}\n`);

    writeReleaseWitnessPack({
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd(),
      outputDir: "release-witness",
      githubReleaseSnapshotPath: path.basename(snapshotPath)
    });

    assert.equal(
      fs.existsSync(
        path.join(rootDirectory, "release-witness", GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH)
      ),
      true
    );

    const rerun = writeReleaseWitnessPack({
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd(),
      outputDir: "release-witness"
    });

    assert.equal(rerun.witness.optional_github_release_state.status, "not_provided");
    assert.equal(
      fs.existsSync(
        path.join(rootDirectory, "release-witness", GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH)
      ),
      false
    );
  });
});

test("release-witness-pack CLI accepts an optional GitHub release snapshot", () => {
  withRepoFixtureDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, {
      signUpdater: false,
      workspaceRoot: process.cwd()
    });
    const snapshotPath = writeGitHubReleaseSnapshot(
      rootDirectory,
      fixture.assetDirectory,
      fixture.releaseTag
    );
    const scriptPath = path.join(process.cwd(), "scripts", "release", "release-witness-pack.js");
    const outputDirectory = path.join(rootDirectory, "release-witness");
    const output = execFileSync(
      process.execPath,
      [
        scriptPath,
        "--ledger-path",
        path.relative(process.cwd(), fixture.ledgerPath),
        "--output-dir",
        path.relative(process.cwd(), outputDirectory),
        "--github-release-snapshot",
        path.relative(process.cwd(), snapshotPath)
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8"
      }
    );

    assert.match(output, /Wrote release witness pack for v0\.1\.0/);

    const witness = JSON.parse(
      fs.readFileSync(path.join(outputDirectory, RELEASE_WITNESS_FILE_NAME), "utf8")
    );
    const evidence = localEvidenceById(witness);

    assert.equal(witness.status, "ok");
    assert.equal(witness.not_applicable_local_evidence_count, 1);
    assert.equal(evidence.get("latest_json")?.status, "not_applicable");
    assert.equal(witness.optional_github_release_state.provided, true);
    assert.equal(witness.optional_github_release_state.status, "ok");
    assert.equal(
      witness.optional_github_release_state.asset_delta_vs_local_publish.status,
      "ok"
    );
    assert.equal(witness.external_evidence[0].status, "copied");
    assert.equal(
      witness.external_evidence[0].copied_output_relative_path,
      GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH
    );
    const copiedSnapshot = fs.readFileSync(
      path.join(outputDirectory, GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH),
      "utf8"
    );
    assert.equal(copiedSnapshot.includes("customerEmail"), false);
    assert.equal(copiedSnapshot.includes("internalNotes"), false);
  });
});

test("release witness rejects symlinked publish evidence without touching the target", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const releaseIndexPath = path.join(fixture.assetDirectory, "release-index.json");
    const outsideSentinel = path.join(rootDirectory, "outside-release-index.json");
    fs.copyFileSync(releaseIndexPath, outsideSentinel);
    fs.rmSync(releaseIndexPath);
    fs.symlinkSync(outsideSentinel, releaseIndexPath);
    assert.throws(
      () =>
        writeReleaseWitnessPack({
          workspaceRoot: rootDirectory,
          boundaryRepoRoot: process.cwd(),
          outputDir: "release-witness"
        }),
      /symlink/
    );
    assert.equal(fs.readFileSync(outsideSentinel, "utf8").includes("v0.1.0"), true);
    assert.equal(fs.existsSync(path.join(rootDirectory, "release-witness")), false);
  });
});

test("release witness rejects unsafe staged artifact names and preserves prior output", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const options = {
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd(),
      outputDir: "release-witness"
    };
    writeReleaseWitnessPack(options);
    const witnessPath = path.join(rootDirectory, "release-witness", RELEASE_WITNESS_FILE_NAME);
    const priorWitness = fs.readFileSync(witnessPath, "utf8");
    const releaseIndexPath = path.join(fixture.assetDirectory, "release-index.json");
    const releaseIndex = JSON.parse(fs.readFileSync(releaseIndexPath, "utf8"));
    releaseIndex.manifests[0].artifacts[0].staged_file_name = "../../outside-secret";
    fs.writeFileSync(releaseIndexPath, `${JSON.stringify(releaseIndex, null, 2)}\n`);
    refreshLedgerPointer(rootDirectory, fixture.ledgerPath, releaseIndexPath);
    assert.throws(() => writeReleaseWitnessPack(options), /safe basename/);
    assert.equal(fs.readFileSync(witnessPath, "utf8"), priorWitness);
    assert.equal(fs.existsSync(path.join(rootDirectory, "outside-secret")), false);
  });
});

test("release witness detects duplicate release inventory and ledger pointer drift", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    ledger.publish_evidence.release_index.sha256 = "0".repeat(64);
    fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    assert.throws(
      () =>
        writeReleaseWitnessPack({
          workspaceRoot: rootDirectory,
          boundaryRepoRoot: process.cwd()
        }),
      /pointer digest or size mismatch/
    );

    const refreshed = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const releaseIndexPath = path.join(refreshed.assetDirectory, "release-index.json");
    const releaseIndex = JSON.parse(fs.readFileSync(releaseIndexPath, "utf8"));
    releaseIndex.manifests.push(structuredClone(releaseIndex.manifests[0]));
    releaseIndex.manifests[1].artifacts.push(
      structuredClone(releaseIndex.manifests[1].artifacts[0])
    );
    fs.writeFileSync(releaseIndexPath, `${JSON.stringify(releaseIndex, null, 2)}\n`);
    refreshLedgerPointer(rootDirectory, refreshed.ledgerPath, releaseIndexPath);
    assert.throws(
      () =>
        writeReleaseWitnessPack({
          workspaceRoot: rootDirectory,
          boundaryRepoRoot: process.cwd()
        }),
      /duplicate staged file|exactly these variants/
    );
  });
});

test("release witness rejects identically malformed staged and published manifests", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const options = {
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd()
    };
    writeReleaseWitnessPack(options);
    const witnessPath = path.join(rootDirectory, "release-witness", RELEASE_WITNESS_FILE_NAME);
    const priorWitness = fs.readFileSync(witnessPath, "utf8");
    const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    const stagedPath = path.join(
      rootDirectory,
      ledger.variant_evidence[0].manifest.workspace_relative_path
    );
    const staged = JSON.parse(fs.readFileSync(stagedPath, "utf8"));
    delete staged.artifacts[0].kind;
    fs.writeFileSync(stagedPath, `${JSON.stringify(staged, null, 2)}\n`);
    const releaseIndexPath = path.join(fixture.assetDirectory, "release-index.json");
    const releaseIndex = JSON.parse(fs.readFileSync(releaseIndexPath, "utf8"));
    const publishedManifest = releaseIndex.manifests.find(
      (manifest) => manifest.variant === staged.variant
    );
    delete publishedManifest.artifacts[0].kind;
    fs.writeFileSync(releaseIndexPath, `${JSON.stringify(releaseIndex, null, 2)}\n`);
    refreshLedgerPointer(rootDirectory, fixture.ledgerPath, stagedPath);
    refreshLedgerPointer(rootDirectory, fixture.ledgerPath, releaseIndexPath);
    const refreshedLedger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    const stagedPointer = refreshedLedger.variant_evidence.find(
      (entry) => entry.variant === staged.variant
    ).manifest;
    stagedPointer.size_bytes = fs.lstatSync(stagedPath).size;
    stagedPointer.sha256 = sha256File(stagedPath);
    fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(refreshedLedger, null, 2)}\n`);
    assert.throws(() => writeReleaseWitnessPack(options), /must include kind/);
    assert.equal(fs.readFileSync(witnessPath, "utf8"), priorWitness);
  });
});

test("release witness rejects incomplete, duplicate, and duplicate-variant ledger evidence", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    ledger.publish_evidence.upload_candidates.pop();
    fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    assert.throws(
      () =>
        writeReleaseWitnessPack({
          workspaceRoot: rootDirectory,
          boundaryRepoRoot: process.cwd()
        }),
      /must exactly match the publish inventory/
    );
  });

  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    ledger.publish_evidence.upload_candidates.push(
      structuredClone(ledger.publish_evidence.upload_candidates[0])
    );
    fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    assert.throws(
      () =>
        writeReleaseWitnessPack({
          workspaceRoot: rootDirectory,
          boundaryRepoRoot: process.cwd()
        }),
      /Duplicate release upload candidate/
    );
  });

  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    ledger.variant_evidence.push(structuredClone(ledger.variant_evidence[0]));
    fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    assert.throws(
      () =>
        writeReleaseWitnessPack({
          workspaceRoot: rootDirectory,
          boundaryRepoRoot: process.cwd()
        }),
      /Duplicate release evidence variant/
    );
  });
});

test("release witness inventories large publish binaries without copying them", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const largePath = path.join(fixture.assetDirectory, "large-public-installer.bin");
    fs.writeFileSync(largePath, Buffer.alloc(9 * 1024 * 1024, 7));
    const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
    ledger.publish_evidence.upload_candidates.push({
      workspace_relative_path: path.relative(rootDirectory, largePath).split(path.sep).join("/"),
      size_bytes: fs.lstatSync(largePath).size,
      sha256: sha256File(largePath)
    });
    fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    const witness = writeReleaseWitnessPack({
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd()
    }).witness;
    assert.ok(
      witness.local_publish_inventory.files.some(
        (entry) => entry.file_name === "large-public-installer.bin"
      )
    );
    const copyRoot = path.join(rootDirectory, "copy-output");
    fs.mkdirSync(copyRoot);
    assert.throws(() => copySafeFile(largePath, copyRoot, "large.bin"), /size cap/);
  });
});

test("release witness reports duplicate GitHub snapshot asset names", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: false });
    const snapshotPath = writeGitHubReleaseSnapshot(
      rootDirectory,
      fixture.assetDirectory,
      fixture.releaseTag
    );
    const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
    snapshot.assets.push(structuredClone(snapshot.assets[0]));
    fs.writeFileSync(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`);
    const witness = writeReleaseWitnessPack({
      workspaceRoot: rootDirectory,
      boundaryRepoRoot: process.cwd(),
      githubReleaseSnapshotPath: snapshotPath
    }).witness;
    assert.equal(witness.status, "warning");
    assert.deepEqual(
      witness.optional_github_release_state.asset_delta_vs_local_publish
        .duplicate_asset_names,
      [snapshot.assets[0].name]
    );
  });
});

function runWitnessPackCli(scriptPath, args, env = process.env) {
  let status = 0;
  let stdout = "";
  let stderr = "";
  try {
    stdout = execFileSync(process.execPath, [scriptPath, ...args], {
      cwd: process.cwd(),
      env,
      encoding: "utf8"
    });
  } catch (error) {
    status = error.status ?? 1;
    stdout = error.stdout;
    stderr = error.stderr;
  }
  return { status, stdout, stderr };
}

function prepareWarningStatusWitnessFixture(rootDirectory) {
  const fixture = prepareWitnessInputs(rootDirectory, {
    signUpdater: true,
    workspaceRoot: process.cwd()
  });
  const latestPath = path.join(fixture.assetDirectory, "latest.json");
  fs.rmSync(latestPath);
  const ledger = JSON.parse(fs.readFileSync(fixture.ledgerPath, "utf8"));
  ledger.publish_evidence.upload_candidates = ledger.publish_evidence.upload_candidates.filter(
    (candidate) => candidate.workspace_relative_path !== path.relative(process.cwd(), latestPath).split(path.sep).join("/")
  );
  fs.writeFileSync(fixture.ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
  return fixture;
}

test("release-witness-pack CLI exits 0 on warnings without --strict and 1 with --strict", () => {
  withRepoFixtureDirectory((rootDirectory) => {
    const scriptPath = path.join(process.cwd(), "scripts", "release", "release-witness-pack.js");

    const warningFixture = prepareWarningStatusWitnessFixture(rootDirectory);
    const warningArgs = [
      "--ledger-path",
      path.relative(process.cwd(), warningFixture.ledgerPath),
      "--output-dir",
      path.relative(process.cwd(), path.join(rootDirectory, "release-witness-warning"))
    ];

    const lenient = runWitnessPackCli(scriptPath, warningArgs);
    assert.equal(lenient.status, 0);
    assert.match(lenient.stdout, /status warning/);

    const strict = runWitnessPackCli(scriptPath, [...warningArgs, "--strict"]);
    assert.equal(strict.status, 1);
    assert.match(strict.stdout, /status warning/);
    assert.match(strict.stderr, /--strict/);
    assert.equal(
      fs.existsSync(
        path.join(rootDirectory, "release-witness-warning", RELEASE_WITNESS_FILE_NAME)
      ),
      true
    );

    const okFixture = prepareWitnessInputs(rootDirectory, {
      signUpdater: false,
      workspaceRoot: process.cwd()
    });
    const strictOk = runWitnessPackCli(scriptPath, [
      "--ledger-path",
      path.relative(process.cwd(), okFixture.ledgerPath),
      "--output-dir",
      path.relative(process.cwd(), path.join(rootDirectory, "release-witness-ok")),
      "--strict"
    ]);
    assert.equal(strictOk.status, 0);
    assert.match(strictOk.stdout, /status ok/);
  });
});

test("release-witness-pack CLI keeps failing with exit 1 on hard errors regardless of --strict", () => {
  withRepoFixtureDirectory((rootDirectory) => {
    const scriptPath = path.join(process.cwd(), "scripts", "release", "release-witness-pack.js");
    const missingLedgerArgs = [
      "--ledger-path",
      path.relative(process.cwd(), path.join(rootDirectory, "missing-ledger.json")),
      "--output-dir",
      path.relative(process.cwd(), path.join(rootDirectory, "release-witness-error"))
    ];

    for (const args of [missingLedgerArgs, [...missingLedgerArgs, "--strict"]]) {
      const result = runWitnessPackCli(scriptPath, args);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /ledger is missing|Could not parse|ENOENT/);
    }
  });
});

test("release-witness-pack CLI verifies the requested Windows and Linux scope in strict mode", () => {
  withRepoFixtureDirectory((rootDirectory) => {
    const scriptPath = path.join(process.cwd(), "scripts", "release", "release-witness-pack.js");
    const fixture = prepareWitnessInputs(rootDirectory, {
      signUpdater: false,
      releaseScope: "windows-linux",
      workspaceRoot: process.cwd()
    });
    const outputDirectory = path.relative(process.cwd(), path.join(rootDirectory, "release-witness"));
    const commonArgs = [
      "--ledger-path", path.relative(process.cwd(), fixture.ledgerPath),
      "--output-dir", outputDirectory,
      "--strict"
    ];
    for (const [args, scope] of [
      [commonArgs, "windows-linux"],
      [[...commonArgs, "--release-scope", "windows-linux"], "all"]
    ]) {
      const result = runWitnessPackCli(scriptPath, args, { ...process.env, RELEASE_SCOPE: scope });
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /status ok/);
      const witness = JSON.parse(fs.readFileSync(path.join(outputDirectory, RELEASE_WITNESS_FILE_NAME), "utf8"));
      assert.equal(witness.release_scope, "windows-linux");
    }
    const missingScope = runWitnessPackCli(scriptPath, [...commonArgs, "--release-scope"], {
      ...process.env,
      RELEASE_SCOPE: "windows-linux"
    });
    assert.equal(missingScope.status, 1);
    assert.match(missingScope.stderr, /unknown release scope/i);
  });
});
