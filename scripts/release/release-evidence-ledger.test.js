import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import { buildStagedDownloadsFixture, withTempDirectory, writeFile } from "./release-test-fixtures.js";
import { prepareReleasePublishDirectory } from "./release-publish-assets.js";
import { buildReleaseEvidenceLedger, writeReleaseEvidenceLedger } from "./release-evidence-ledger.js";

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

    assert.equal(ledger.verification_summary.variantCount, 4);
    assert.equal(ledger.publish_evidence.latest_json?.workspace_relative_path.endsWith("latest.json"), true);
    assert.equal(ledger.rollback_scenarios.length, 3);
    assert.equal(ledger.variant_evidence[0].artifacts.length > 0, true);
    assert.equal(ledger.publication_steps.some((step) => step.id === "write-release-evidence-ledger"), true);
    assert.equal(ledger.transfer_fixture_evidence.available, false);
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
