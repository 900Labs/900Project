import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { buildStaticUpdaterJson } from "./build-static-updater-json.js";
import { collectPublishAssets } from "./collect-publish-assets.js";
import {
  deriveUpdaterArtifacts,
  normalizeArch,
  releaseConfigsForVariant,
  renameVariantRelativePath,
  tauriBuildArgsForVariant
} from "./release-artifacts.js";
import { stageReleaseArtifacts } from "./stage-release-artifacts.js";

test("offline windows variant renames installer files predictably", () => {
  assert.equal(
    renameVariantRelativePath("nsis/900Project_0.1.0_x64-setup.exe", "windows-offline"),
    "nsis/900Project_0.1.0_x64-setup-offline-webview2.exe"
  );
  assert.equal(
    renameVariantRelativePath("nsis/900Project_0.1.0_x64-setup.exe.sig", "windows-online"),
    "nsis/900Project_0.1.0_x64-setup.exe.sig"
  );
});

test("variant build args include updater and offline config overlays only when needed", () => {
  assert.deepEqual(releaseConfigsForVariant("windows-online", true), [
    "src-tauri/tauri.release-updater.conf.json"
  ]);
  assert.deepEqual(releaseConfigsForVariant("windows-offline", true), [
    "src-tauri/tauri.windows.offline.conf.json"
  ]);
  assert.deepEqual(tauriBuildArgsForVariant("linux", false), [
    "build",
    "--ci",
    "--bundles",
    "appimage,deb"
  ]);
});

test("normalizeArch accepts GitHub runner and Node arch names", () => {
  assert.equal(normalizeArch("X64"), "x86_64");
  assert.equal(normalizeArch("arm64"), "aarch64");
});

test("deriveUpdaterArtifacts pairs payloads and signatures by relative path", () => {
  const files = [
    {
      kind: "installer",
      relativePath: "bundle/nsis/app-setup.exe"
    },
    {
      kind: "signature",
      relativePath: "bundle/nsis/app-setup.exe.sig"
    }
  ];

  assert.deepEqual(deriveUpdaterArtifacts(files, "windows", "x86_64"), [
    {
      fileName: "app-setup.exe",
      platformKey: "windows-x86_64",
      relativePath: "bundle/nsis/app-setup.exe",
      signatureFileName: "app-setup.exe.sig",
      signatureRelativePath: "bundle/nsis/app-setup.exe.sig"
    }
  ]);
});

test("stage, collect, and build latest.json across release variants", async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "900project-release-test-"));

  try {
    const sourceWindowsOnline = path.join(tempRoot, "source-windows-online");
    const sourceWindowsOffline = path.join(tempRoot, "source-windows-offline");
    const sourceLinux = path.join(tempRoot, "source-linux");
    const downloads = path.join(tempRoot, "downloads");
    const publish = path.join(tempRoot, "publish");

    await mkdir(path.join(sourceWindowsOnline, "nsis"), { recursive: true });
    await mkdir(path.join(sourceWindowsOffline, "nsis"), { recursive: true });
    await mkdir(path.join(sourceLinux, "appimage"), { recursive: true });
    await mkdir(downloads, { recursive: true });

    await writeFile(
      path.join(sourceWindowsOnline, "nsis", "900Project_0.1.0_x64-setup.exe"),
      "windows-online-installer"
    );
    await writeFile(
      path.join(sourceWindowsOnline, "nsis", "900Project_0.1.0_x64-setup.exe.sig"),
      "signature-windows-online"
    );
    await writeFile(
      path.join(sourceWindowsOffline, "nsis", "900Project_0.1.0_x64-setup.exe"),
      "windows-offline-installer"
    );
    await writeFile(
      path.join(sourceLinux, "appimage", "900Project_0.1.0_amd64.AppImage"),
      "linux-appimage"
    );
    await writeFile(
      path.join(sourceLinux, "appimage", "900Project_0.1.0_amd64.AppImage.sig"),
      "signature-linux"
    );

    await stageReleaseArtifacts({
      outputDirectory: path.join(downloads, "900project-windows-online-v0.1.0"),
      releaseTag: "v0.1.0",
      runnerArch: "X64",
      sourceDirectory: sourceWindowsOnline,
      variantName: "windows-online",
      version: "0.1.0"
    });
    await stageReleaseArtifacts({
      outputDirectory: path.join(downloads, "900project-windows-offline-v0.1.0"),
      releaseTag: "v0.1.0",
      runnerArch: "X64",
      sourceDirectory: sourceWindowsOffline,
      variantName: "windows-offline",
      version: "0.1.0"
    });
    await stageReleaseArtifacts({
      outputDirectory: path.join(downloads, "900project-linux-v0.1.0"),
      releaseTag: "v0.1.0",
      runnerArch: "X64",
      sourceDirectory: sourceLinux,
      variantName: "linux",
      version: "0.1.0"
    });

    const releaseIndex = await collectPublishAssets({
      assetBaseUrl: "https://github.com/900Labs/900Project/releases/download/v0.1.0",
      inputDirectory: downloads,
      outputDirectory: publish,
      releaseTag: "v0.1.0"
    });

    assert.equal(releaseIndex.assets.some((asset) => asset.fileName.includes("-offline-webview2.exe")), true);
    assert.equal(releaseIndex.updaters.length, 2);

    const latestJson = await buildStaticUpdaterJson({
      inputPath: path.join(publish, "release-index.json"),
      notes: "Release v0.1.0",
      outputPath: path.join(publish, "latest.json"),
      pubDate: "2026-06-22T12:00:00.000Z"
    });

    assert.deepEqual(Object.keys(latestJson.platforms).sort(), ["linux-x86_64", "windows-x86_64"]);
    assert.equal(
      latestJson.platforms["windows-x86_64"].url,
      "https://github.com/900Labs/900Project/releases/download/v0.1.0/900Project_0.1.0_x64-setup.exe"
    );
    assert.equal(
      latestJson.platforms["linux-x86_64"].signature,
      "signature-linux"
    );

    const latestJsonText = await readFile(path.join(publish, "latest.json"), "utf8");
    assert.match(latestJsonText, /"windows-x86_64"/);
  } finally {
    await rm(tempRoot, { force: true, recursive: true });
  }
});
