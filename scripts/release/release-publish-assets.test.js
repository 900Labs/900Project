import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import {
  buildStagedDownloadsFixture,
  withTempDirectory
} from "./release-test-fixtures.js";
import {
  prepareReleasePublishDirectory,
  publishReleaseAssets
} from "./release-publish-assets.js";

test("prepareReleasePublishDirectory rebuilds the publish directory from staged downloads", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: true });
    const assetDirectory = path.join(rootDirectory, "release-publish");

    const result = prepareReleasePublishDirectory({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: true
    });

    assert.equal(result.variantCount, 4);
    assert.equal(result.updaterEnabled, true);
    assert.equal(fs.existsSync(path.join(assetDirectory, "release-index.json")), true);
    assert.equal(fs.existsSync(path.join(assetDirectory, "latest.json")), true);
    assert.equal(fs.existsSync(path.join(assetDirectory, "release-evidence-ledger.json")), true);
  });
});

test("prepareReleasePublishDirectory supports recovery reruns without recollecting assets", () => {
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

    const latestPath = path.join(assetDirectory, "latest.json");
    const before = fs.readFileSync(latestPath, "utf8");

    const result = prepareReleasePublishDirectory({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: true,
      skipCollect: true,
      skipUpdaterManifest: true
    });

    assert.equal(result.variantCount, 4);
    assert.equal(fs.readFileSync(latestPath, "utf8"), before);
  });
});

test("publishReleaseAssets creates a missing draft release and uploads verified assets", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: false });
    const assetDirectory = path.join(rootDirectory, "release-publish");
    const calls = [];

    const execFile = (command, args) => {
      calls.push([command, args]);

      if (args[0] === "release" && args[1] === "view") {
        throw new Error("release not found");
      }

      return "";
    };

    const result = publishReleaseAssets({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      signUpdater: false,
      publish: true,
      execFile,
      cwd: rootDirectory,
      env: {}
    });

    assert.equal(result.published, true);
    assert.equal(result.releaseCreated, true);
    assert.equal(calls[0][0], "gh");
    assert.deepEqual(calls[0][1], ["release", "view", fixture.releaseTag]);
    assert.deepEqual(calls[1][1].slice(0, 6), [
      "release",
      "create",
      fixture.releaseTag,
      "--draft",
      "--title",
      fixture.releaseTag
    ]);
    assert.equal(calls[2][1][0], "release");
    assert.equal(calls[2][1][1], "upload");
    assert.equal(calls[2][1][2], fixture.releaseTag);
    assert.equal(calls[2][1].includes(path.join(assetDirectory, "release-index.json")), true);
    assert.equal(
      calls[2][1].includes(path.join(assetDirectory, "release-evidence-ledger.json")),
      true
    );
  });
});

test("release-publish-assets CLI prepares signed assets from flag-based inputs", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: true });
    const assetDirectory = path.join(rootDirectory, "release-publish");
    const output = execFileSync(
      process.execPath,
      [
        "scripts/release/release-publish-assets.js",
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

    assert.match(output, /Prepared release assets for v0\.1\.0/);
    assert.equal(fs.existsSync(path.join(assetDirectory, "latest.json")), true);
  });
});
