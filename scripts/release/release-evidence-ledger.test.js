import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import {
  buildStagedDownloadsFixture,
  ciArtifactDirectoryName,
  withTempDirectory,
  writeFile
} from "./release-test-fixtures.js";
import { prepareReleasePublishDirectory } from "./release-publish-assets.js";
import {
  buildReleaseEvidenceLedger,
  resolveStagedManifestLocation,
  writeReleaseEvidenceLedger
} from "./release-evidence-ledger.js";

test("buildReleaseEvidenceLedger describes staged and published release evidence", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: true });
    const assetDirectory = path.join(rootDirectory, "release-publish");

    prepareReleasePublishDirectory({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: true
    });

    const ledger = buildReleaseEvidenceLedger({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: true
    });

    assert.equal(ledger.release_scope, "all");
    assert.equal(ledger.verification_summary.variantCount, 5);
    assert.equal(ledger.publish_evidence.latest_json?.workspace_relative_path.endsWith("latest.json"), true);
    assert.equal(ledger.rollback_scenarios.length, 3);
    assert.equal(ledger.variant_evidence[0].artifacts.length > 0, true);
    assert.equal(ledger.publication_steps.some((step) => step.id === "write-release-evidence-ledger"), true);
    assert.equal(ledger.transfer_fixture_evidence.available, false);
  });
});

const REPO = "900Labs/900Project";

test("the scoped ledger verifies all seven packages and preserves scope in replay commands", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: false, releaseScope });
    const options = {
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory: path.join(rootDirectory, "release-publish"),
      releaseTag: fixture.releaseTag,
      repo: REPO,
      signUpdater: false,
      releaseScope
    };
    prepareReleasePublishDirectory(options);

    const ledger = buildReleaseEvidenceLedger(options);
    assert.equal(ledger.release_scope, releaseScope);
    assert.equal(ledger.verification_summary.variantCount, 3);
    assert.equal(ledger.verification_summary.artifactCount, 7);
    assert.deepEqual(ledger.variant_evidence.map(({ variant }) => variant).sort(), [
      "linux", "windows-offline", "windows-online"
    ]);
    for (const step of ledger.publication_steps.slice(1)) {
      for (const { command } of step.commands) {
        assert.match(command, /--release-scope windows-linux\b/);
      }
    }
    assert.throws(() => buildReleaseEvidenceLedger({ ...options, releaseScope: "all" }), /scope|variant/i);
    assert.throws(() => buildReleaseEvidenceLedger({ ...options, releaseScope: "macos" }), /unknown release scope/i);
  });
});

function writeLedgerDocFixtures(rootDirectory) {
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

function runLedgerFixtureCase(rootDirectory, { artifactLayout }) {
  writeLedgerDocFixtures(rootDirectory);
  const fixture = buildStagedDownloadsFixture(rootDirectory, {
    signUpdater: true,
    artifactLayout
  });
  const assetDirectory = path.join(rootDirectory, "release-publish");

  prepareReleasePublishDirectory({
    downloadsRoot: fixture.downloadsRoot,
    assetDirectory,
    releaseTag: fixture.releaseTag,
    repo: REPO,
    signUpdater: true
  });

  return {
    ...fixture,
    assetDirectory,
    ledger: writeReleaseEvidenceLedger({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: REPO,
      signUpdater: true,
      workspaceRoot: rootDirectory
    }).ledger
  };
}

function assertStagedPointerLayout(fixture, directoryNameForVariant) {
  const { ledger } = fixture;
  assert.equal(ledger.verification_summary.variantCount, 5);
  assert.equal(ledger.variant_evidence.length, 5);
  for (const entry of ledger.variant_evidence) {
    const artifactDirectoryName = directoryNameForVariant(entry.variant);
    assert.equal(
      entry.manifest.workspace_relative_path,
      `release-downloads/${artifactDirectoryName}/release-manifest.json`
    );
    assert.equal(
      fs.existsSync(path.join(fixture.downloadsRoot, artifactDirectoryName, "release-manifest.json")),
      true
    );
    for (const artifact of entry.artifacts) {
      assert.equal(
        artifact.staged_pointer.workspace_relative_path,
        `release-downloads/${artifactDirectoryName}/${artifact.staged_file_name}`
      );
      assert.equal(
        fs.existsSync(
          path.join(fixture.downloadsRoot, artifactDirectoryName, artifact.staged_file_name)
        ),
        true
      );
    }
  }
}

test("ledger pointers resolve the flat local staged-download layout", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = runLedgerFixtureCase(rootDirectory, { artifactLayout: "flat" });
    assertStagedPointerLayout(fixture, (variant) => variant);
  });
});

test("ledger pointers resolve the CI download-artifact layout", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = runLedgerFixtureCase(rootDirectory, { artifactLayout: "ci" });
    assertStagedPointerLayout(fixture, (variant) =>
      ciArtifactDirectoryName(variant, fixture.releaseTag)
    );
  });
});

test("resolveStagedManifestLocation falls back to discovery and reports searched locations", () => {
  withTempDirectory((rootDirectory) => {
    const downloadsRoot = path.join(rootDirectory, "release-downloads");
    const nestedManifestPath = path.join(
      downloadsRoot,
      "nested-upload",
      "linux",
      "release-manifest.json"
    );
    writeFile(nestedManifestPath, `${JSON.stringify({ variant: "linux" })}\n`);

    assert.equal(
      resolveStagedManifestLocation({
        downloadsRoot,
        releaseTag: "v0.1.0",
        variant: "linux",
        discoveredLocations: new Map([
          ["linux", { manifest: { variant: "linux" }, manifestPath: nestedManifestPath }]
        ])
      }),
      nestedManifestPath
    );

    assert.throws(
      () =>
        resolveStagedManifestLocation({
          downloadsRoot,
          releaseTag: "v0.1.0",
          variant: "macos"
        }),
      (error) => {
        assert.match(error.message, /Unable to locate release-manifest\.json for variant macos/);
        assert.match(error.message, /release-downloads\/macos\/release-manifest\.json/);
        assert.match(error.message, /release-downloads\/900project-macos-v0\.1\.0\/release-manifest\.json/);
        assert.match(error.message, /release-downloads\/\*\*\/release-manifest\.json/);
        return true;
      }
    );
  });
});

test("writeReleaseEvidenceLedger records available transfer fixture evidence", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: false });
    const assetDirectory = path.join(rootDirectory, "release-publish");
    const transferCatalogPath = path.join(rootDirectory, "artifacts", "transfer-fixtures", "catalog.json");

    prepareReleasePublishDirectory({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: false
    });

    writeFile(
      transferCatalogPath,
      `${JSON.stringify(
        {
          generated_at: "2026-07-03T00:00:00.000Z",
          scenarios: [
            { id: "roundtrip-basic" },
            { id: "attachment-conflict-review" },
            { id: "stale-attachment-repair" }
          ]
        },
        null,
        2
      )}\n`
    );

    const { ledger, outputPath } = writeReleaseEvidenceLedger({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: false,
      transferFixtureCatalogPath: transferCatalogPath
    });

    assert.equal(fs.existsSync(outputPath), true);
    assert.equal(ledger.transfer_fixture_evidence.available, true);
    assert.deepEqual(ledger.transfer_fixture_evidence.scenario_ids, [
      "attachment-conflict-review",
      "roundtrip-basic",
      "stale-attachment-repair"
    ]);
  });
});

test("release-evidence-ledger CLI writes the default ledger file", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: true });
    const assetDirectory = path.join(rootDirectory, "release-publish");

    prepareReleasePublishDirectory({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: true
    });

    const output = execFileSync(
      process.execPath,
      [
        "scripts/release/release-evidence-ledger.js",
        "--downloads-root",
        fixture.downloadsRoot,
        "--asset-directory",
        assetDirectory,
        "--release-tag",
        fixture.releaseTag,
        "--repo",
        "900Labs/900Project",
        "--sign-updater",
        "true"
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8"
      }
    );

    assert.match(output, /Wrote release evidence ledger for v0\.1\.0/);
    assert.equal(
      fs.existsSync(path.join(assetDirectory, "release-evidence-ledger.json")),
      true
    );
  });
});

test("release-evidence-ledger CLI accepts RELEASE_SCOPE and the explicit scope flag", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, {
      signUpdater: false,
      releaseScope: "windows-linux"
    });
    const assetDirectory = path.join(rootDirectory, "release-publish");
    prepareReleasePublishDirectory({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: REPO,
      releaseScope: "windows-linux"
    });

    const cliArgs = [
      "scripts/release/release-evidence-ledger.js",
      "--downloads-root", fixture.downloadsRoot,
      "--asset-directory", assetDirectory,
      "--release-tag", fixture.releaseTag,
      "--repo", REPO,
      "--sign-updater", "false"
    ];
    const ledgerPath = path.join(assetDirectory, "release-evidence-ledger.json");
    for (const [args, scope] of [
      [cliArgs, "windows-linux"],
      [[...cliArgs, "--release-scope", "windows-linux"], "all"]
    ]) {
      execFileSync(process.execPath, args, {
        env: { ...process.env, RELEASE_SCOPE: scope },
        encoding: "utf8"
      });
      assert.equal(JSON.parse(fs.readFileSync(ledgerPath, "utf8")).release_scope, "windows-linux");
    }
  });
});
