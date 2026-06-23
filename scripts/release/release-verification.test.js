import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import {
  createUpdaterReleaseManifest,
  listFilesRecursive,
  loadReleaseManifests,
  stageReleaseArtifacts
} from "./release-artifacts.js";
import {
  verifyPublishedRelease,
  verifyReleaseManifests
} from "./release-verification.js";

function withTempDirectory(callback) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-release-verify-"));
  try {
    callback(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function writeFile(filePath, contents = "fixture") {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, contents);
}

function createBundleFixtures(rootDirectory, signUpdater) {
  const fixtures = {
    linux: path.join(rootDirectory, "linux"),
    macos: path.join(rootDirectory, "macos"),
    "windows-online": path.join(rootDirectory, "windows-online"),
    "windows-offline": path.join(rootDirectory, "windows-offline")
  };

  writeFile(path.join(fixtures.linux, "appimage", "900Project_0.1.0_x64.AppImage"), "linux-app");
  if (signUpdater) {
    writeFile(
      path.join(fixtures.linux, "appimage", "900Project_0.1.0_x64.AppImage.sig"),
      "linux-signature\n"
    );
  }

  writeFile(path.join(fixtures.macos, "dmg", "900Project_0.1.0_aarch64.dmg"), "mac-dmg");
  if (signUpdater) {
    writeFile(
      path.join(fixtures.macos, "updater", "900Project_0.1.0_aarch64.app.tar.gz"),
      "mac-updater"
    );
    writeFile(
      path.join(fixtures.macos, "updater", "900Project_0.1.0_aarch64.app.tar.gz.sig"),
      "mac-signature\n"
    );
  }

  writeFile(path.join(fixtures["windows-online"], "nsis", "900Project_0.1.0_x64-setup.exe"), "win-exe");
  writeFile(
    path.join(fixtures["windows-online"], "msi", "900Project_0.1.0_x64_en-US.msi"),
    "win-msi"
  );
  if (signUpdater) {
    writeFile(
      path.join(fixtures["windows-online"], "nsis", "900Project_0.1.0_x64-setup.exe.sig"),
      "windows-exe-signature\n"
    );
    writeFile(
      path.join(fixtures["windows-online"], "msi", "900Project_0.1.0_x64_en-US.msi.sig"),
      "windows-msi-signature\n"
    );
  }

  writeFile(
    path.join(fixtures["windows-offline"], "nsis", "900Project_0.1.0_x64-setup.exe"),
    "win-offline-exe"
  );
  writeFile(
    path.join(fixtures["windows-offline"], "msi", "900Project_0.1.0_x64_en-US.msi"),
    "win-offline-msi"
  );

  return fixtures;
}

function buildPublishedFixture(rootDirectory, { signUpdater }) {
  const releaseTag = "v0.1.0";
  const downloadsRoot = path.join(rootDirectory, "release-downloads");
  const assetDirectory = path.join(rootDirectory, "release-publish");
  const bundleFixtures = createBundleFixtures(path.join(rootDirectory, "bundles"), signUpdater);

  for (const [variant, bundleRoot] of Object.entries(bundleFixtures)) {
    stageReleaseArtifacts({
      bundleRoot,
      outputDirectory: path.join(downloadsRoot, variant),
      releaseTag,
      variant,
      signUpdater
    });
  }

  fs.mkdirSync(assetDirectory, { recursive: true });
  for (const absolutePath of listFilesRecursive(downloadsRoot)) {
    if (path.basename(absolutePath) === "release-manifest.json") {
      continue;
    }

    fs.copyFileSync(absolutePath, path.join(assetDirectory, path.basename(absolutePath)));
  }

  const manifests = loadReleaseManifests(downloadsRoot);
  fs.writeFileSync(
    path.join(assetDirectory, "release-index.json"),
    `${JSON.stringify(
      {
        release_tag: releaseTag,
        generated_at: "2026-06-23T00:00:00.000Z",
        manifests
      },
      null,
      2
    )}\n`
  );

  if (signUpdater) {
    const latest = createUpdaterReleaseManifest(manifests, {
      releaseTag,
      repo: "900Labs/900Project",
      assetDirectory
    });
    latest.pub_date = "2026-06-23T00:00:00.000Z";
    fs.writeFileSync(path.join(assetDirectory, "latest.json"), `${JSON.stringify(latest, null, 2)}\n`);
  }

  return { downloadsRoot, assetDirectory, releaseTag, manifests };
}

test("verifyPublishedRelease accepts unsigned published assets", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildPublishedFixture(rootDirectory, { signUpdater: false });
    const result = verifyPublishedRelease({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory: fixture.assetDirectory,
      releaseTag: fixture.releaseTag,
      signUpdater: false
    });

    assert.equal(result.variantCount, 4);
    assert.equal(result.updaterEnabled, false);
    assert.deepEqual(result.variants, [
      "linux",
      "macos",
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

    assert.equal(result.variantCount, 4);
    assert.equal(result.updaterEnabled, true);
    assert.deepEqual(result.updaterTargets, [
      "darwin-aarch64",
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
