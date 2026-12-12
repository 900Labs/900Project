import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  createUpdaterReleaseManifest,
  listFilesRecursive,
  loadReleaseManifests,
  stageReleaseArtifacts
} from "./release-artifacts.js";
import { releaseVariantsForScope } from "./release-scope.js";

export function withTempDirectory(callback) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-release-"));
  try {
    callback(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

export function writeFile(filePath, contents = "fixture") {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, contents);
}

export function createBundleFixtures(rootDirectory, signUpdater) {
  const fixtures = {
    linux: path.join(rootDirectory, "linux"),
    macos: path.join(rootDirectory, "macos"),
    "macos-intel": path.join(rootDirectory, "macos-intel"),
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
      path.join(fixtures.macos, "macos", "900Project.app.tar.gz"),
      "mac-updater"
    );
    writeFile(
      path.join(fixtures.macos, "macos", "900Project.app.tar.gz.sig"),
      "mac-signature\n"
    );
  }

  writeFile(path.join(fixtures["macos-intel"], "dmg", "900Project_0.1.0_x64.dmg"), "mac-intel-dmg");
  if (signUpdater) {
    writeFile(
      path.join(fixtures["macos-intel"], "macos", "900Project.app.tar.gz"),
      "mac-intel-updater"
    );
    writeFile(
      path.join(fixtures["macos-intel"], "macos", "900Project.app.tar.gz.sig"),
      "mac-intel-signature\n"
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

export function ciArtifactDirectoryName(variant, releaseTag = "v0.1.0") {
  return `900project-${variant}-${releaseTag}`;
}

export function buildStagedDownloadsFixture(
  rootDirectory,
  { signUpdater, releaseTag = "v0.1.0", artifactLayout = "flat", releaseScope = "all" } = {}
) {
  const downloadsRoot = path.join(rootDirectory, "release-downloads");
  const bundleFixtures = createBundleFixtures(path.join(rootDirectory, "bundles"), signUpdater);
  const stagedDirectoryName = (variant) =>
    artifactLayout === "ci" ? ciArtifactDirectoryName(variant, releaseTag) : variant;

  if (releaseScope === "windows-linux") {
    writeFile(path.join(bundleFixtures.linux, "deb", "900Project_0.1.0_amd64.deb"), "linux-deb");
    writeFile(path.join(bundleFixtures.linux, "rpm", "900Project-0.1.0-1.x86_64.rpm"), "linux-rpm");
  }
  for (const variant of releaseVariantsForScope(releaseScope)) {
    const bundleRoot = bundleFixtures[variant];
    stageReleaseArtifacts({
      bundleRoot,
      outputDirectory: path.join(downloadsRoot, stagedDirectoryName(variant)),
      releaseTag,
      variant,
      signUpdater
    });
  }

  const manifests = loadReleaseManifests(downloadsRoot);
  return { artifactLayout, bundleFixtures, downloadsRoot, manifests, releaseTag };
}

export function buildPublishedFixture(
  rootDirectory,
  { signUpdater, releaseTag = "v0.1.0", repo = "900Labs/900Project", artifactLayout = "flat", releaseScope = "all" } = {}
) {
  const staged = buildStagedDownloadsFixture(rootDirectory, {
    signUpdater, releaseTag, artifactLayout, releaseScope
  });
  const assetDirectory = path.join(rootDirectory, "release-publish");
  fs.mkdirSync(assetDirectory, { recursive: true });

  for (const absolutePath of listFilesRecursive(staged.downloadsRoot)) {
    if (path.basename(absolutePath) === "release-manifest.json") {
      continue;
    }

    fs.copyFileSync(absolutePath, path.join(assetDirectory, path.basename(absolutePath)));
  }

  fs.writeFileSync(
    path.join(assetDirectory, "release-index.json"),
    `${JSON.stringify(
      {
        release_tag: releaseTag,
        release_scope: releaseScope,
        generated_at: "2026-06-23T00:00:00.000Z",
        manifests: staged.manifests
      },
      null,
      2
    )}\n`
  );

  if (signUpdater) {
    const latest = createUpdaterReleaseManifest(staged.manifests, {
      releaseTag,
      repo,
      assetDirectory
    });
    latest.pub_date = "2026-06-23T00:00:00.000Z";
    fs.writeFileSync(path.join(assetDirectory, "latest.json"), `${JSON.stringify(latest, null, 2)}\n`);
  }

  return {
    ...staged,
    assetDirectory
  };
}
