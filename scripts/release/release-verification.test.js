import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import {
  verifyPublishedRelease,
  verifyReleaseManifests
} from "./release-verification.js";
import { buildPublishedFixture, withTempDirectory } from "./release-test-fixtures.js";
import { loadReleaseManifests } from "./release-artifacts.js";

test("verifyPublishedRelease accepts unsigned published assets", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: false });
    const result = verifyPublishedRelease({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory: fixture.assetDirectory,
      releaseTag: fixture.releaseTag,
      signUpdater: false
    });

    assert.equal(result.variantCount, 5);
    assert.equal(result.updaterEnabled, false);
    assert.deepEqual(result.variants, [
      "linux",
      "macos",
      "macos-intel",
      "windows-offline",
      "windows-online"
    ]);
  });
});

test("verifyPublishedRelease accepts signed updater assets", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: true });
    const result = verifyPublishedRelease({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory: fixture.assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: true
    });

    assert.equal(result.variantCount, 5);
    assert.equal(result.updaterEnabled, true);
    assert.deepEqual(result.updaterTargets, [
      "darwin-aarch64",
      "darwin-x86_64",
      "linux-x86_64",
      "windows-x86_64"
    ]);
  });
});

test("verifyPublishedRelease rejects latest.json when updater signing is disabled", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: false });
    fs.writeFileSync(path.join(fixture.assetDirectory, "latest.json"), '{"version":"0.1.0"}\n');

    assert.throws(
      () =>
        verifyPublishedRelease({
          downloadsRoot: fixture.downloadsRoot,
          assetDirectory: fixture.assetDirectory,
          releaseTag: fixture.releaseTag,
          signUpdater: false
        }),
      /latest\.json is present/
    );
  });
});

test("verifyPublishedRelease rejects a signed release without latest.json", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: true });
    fs.rmSync(path.join(fixture.assetDirectory, "latest.json"));

    assert.throws(
      () =>
        verifyPublishedRelease({
          downloadsRoot: fixture.downloadsRoot,
          assetDirectory: fixture.assetDirectory,
          releaseTag: fixture.releaseTag,
          repo: "900Labs/900Project",
          signUpdater: true
        }),
      /latest\.json is missing/
    );
  });
});

test("verifyReleaseManifests rejects offline Windows artifacts without the suffix", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: false });
    const manifests = structuredClone(fixture.manifests);
    const offline = manifests.find((manifest) => manifest.variant === "windows-offline");
    offline.artifacts[0].staged_file_name = "900Project_0.1.0_x64_en-US.msi";

    assert.throws(
      () =>
        verifyReleaseManifests(manifests, {
          releaseTag: fixture.releaseTag,
          signUpdater: false
        }),
      /offline-webview2/
    );
  });
});

test("verifyReleaseManifests rejects staged path traversal before file access", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: true });
    const manifests = loadReleaseManifests(fixture.downloadsRoot);
    manifests[0].artifacts[0].staged_file_name = "../../local-secret";
    assert.throws(
      () =>
        verifyReleaseManifests(manifests, {
          releaseTag: fixture.releaseTag,
          signUpdater: true
        }),
      /safe basename/
    );
  });
});

test("verifyPublishedRelease rejects a symlinked asset root", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: false });
    const linkedAssets = path.join(rootDirectory, "linked-assets");
    fs.symlinkSync(fixture.assetDirectory, linkedAssets, "dir");
    assert.throws(
      () =>
        verifyPublishedRelease({
          downloadsRoot: fixture.downloadsRoot,
          assetDirectory: linkedAssets,
          releaseTag: fixture.releaseTag,
          signUpdater: false
        }),
      /symlink/
    );
  });
});

test("updater manifest validation rejects dropped, tampered, and mispaired signatures", () => {
  const freshManifests = (rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: true });
    return {
      fixture,
      manifests: loadReleaseManifests(fixture.downloadsRoot)
    };
  };

  withTempDirectory((rootDirectory) => {
    const { fixture, manifests } = freshManifests(rootDirectory);
    const linux = manifests.find((manifest) => manifest.variant === "linux");
    linux.artifacts = linux.artifacts.filter(
      (artifact) => artifact.kind !== "updater-signature"
    );
    assert.throws(
      () =>
        verifyReleaseManifests(manifests, {
          releaseTag: fixture.releaseTag,
          signUpdater: true
        }),
      /missing updater signature|missing its exact signature/
    );
  });

  withTempDirectory((rootDirectory) => {
    const { fixture, manifests } = freshManifests(rootDirectory);
    const mac = manifests.find((manifest) => manifest.variant === "macos");
    const signature = mac.artifacts.find(
      (artifact) => artifact.kind === "updater-signature"
    );
    signature.updater_target = "darwin-x86_64";
    assert.throws(
      () =>
        verifyReleaseManifests(manifests, {
          releaseTag: fixture.releaseTag,
          signUpdater: true
        }),
      /has target|classification|variant\/platform\/target/
    );
  });

  withTempDirectory((rootDirectory) => {
    const { fixture, manifests } = freshManifests(rootDirectory);
    const windows = manifests.find((manifest) => manifest.variant === "windows-online");
    const signatures = windows.artifacts.filter(
      (artifact) => artifact.kind === "updater-signature"
    );
    const firstSubject = signatures[0].subject_staged_file_name;
    signatures[0].subject_staged_file_name = signatures[1].subject_staged_file_name;
    signatures[1].subject_staged_file_name = firstSubject;
    assert.throws(
      () =>
        verifyReleaseManifests(manifests, {
          releaseTag: fixture.releaseTag,
          signUpdater: true
        }),
      /named exactly|exact signature/
    );
  });
});

test("release classification rejects platform-inappropriate payload extensions", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: true });
    const manifests = loadReleaseManifests(fixture.downloadsRoot);
    const linux = manifests.find((manifest) => manifest.variant === "linux");
    const payload = linux.artifacts.find((artifact) => artifact.kind === "standard-bundle");
    payload.file_name = "payload.exe";
    payload.staged_file_name = "payload.exe";
    payload.source_relative_path = "nsis/payload.exe";
    assert.throws(
      () =>
        verifyReleaseManifests(manifests, {
          releaseTag: fixture.releaseTag,
          signUpdater: true
        }),
      /release classification/
    );

    payload.file_name = "payload.bin";
    payload.staged_file_name = "payload.bin";
    payload.source_relative_path = "payload.bin";
    assert.throws(
      () =>
        verifyReleaseManifests(manifests, {
          releaseTag: fixture.releaseTag,
          signUpdater: true
        }),
      /release classification/
    );
  });
});

test("verify-publish-assets CLI accepts flag-based inputs", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: false });
    const output = execFileSync(
      process.execPath,
      [
        "scripts/release/verify-publish-assets.js",
        "--downloads-root",
        fixture.downloadsRoot,
        "--asset-directory",
        fixture.assetDirectory,
        "--release-tag",
        fixture.releaseTag,
        "--sign-updater",
        "false"
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8"
      }
    );

    assert.match(output, /Verified published release assets for v0\.1\.0/);
  });
});
