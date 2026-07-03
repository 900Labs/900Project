import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import test from "node:test";

import { listFilesRecursive, sha256File } from "./release-artifacts.js";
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
  { signUpdater, notes = "", workspaceRoot = rootDirectory } = {}
) {
  if (workspaceRoot === rootDirectory) {
    writeProcessDocsFixture(rootDirectory);
  }

  const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater });
  const assetDirectory = path.join(rootDirectory, "release-publish");

  prepareReleasePublishDirectory({
    downloadsRoot: fixture.downloadsRoot,
    assetDirectory,
    releaseTag: fixture.releaseTag,
    repo: REPO,
    signUpdater,
    notes,
    generatedAt: FIXED_TIMESTAMP
  });

  writeReleaseEvidenceLedger({
    downloadsRoot: fixture.downloadsRoot,
    assetDirectory,
    releaseTag: fixture.releaseTag,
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
    assert.equal(result.witness.copied_local_evidence_count, 8);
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

test("buildReleaseWitnessPack marks missing local release evidence explicitly", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = prepareWitnessInputs(rootDirectory, { signUpdater: true });
    fs.rmSync(path.join(fixture.assetDirectory, "latest.json"));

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
      /must not live inside the publish directory/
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
  });
});
