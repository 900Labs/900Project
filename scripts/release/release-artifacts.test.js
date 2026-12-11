import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import {
  collectReleaseArtifacts,
  createUpdaterReleaseManifest,
  getReleaseVariantPlan,
  parseBoolean,
  prepareReleaseBuildEnv,
  resolveMacosNotarizationConfig,
  resolveUpdaterBuildEnv,
  sha256File,
  stageReleaseArtifacts,
  stageFileNameForPlan,
  validateStagedFileName
} from "./release-artifacts.js";
import { resolveTauriBuildInvocation, runBuildVariant } from "./build-variant.js";
import { createBundleFixtures } from "./release-test-fixtures.js";

function withTempDirectory(callback) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-release-"));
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

test("parseBoolean accepts common release workflow values", () => {
  assert.equal(parseBoolean("true"), true);
  assert.equal(parseBoolean("false"), false);
  assert.equal(parseBoolean("1"), true);
  assert.equal(parseBoolean("", true), true);
  assert.throws(() => parseBoolean("maybe"));
});

test("windows offline plan does not opt into updater artifacts", () => {
  const plan = getReleaseVariantPlan("windows-offline", { signUpdater: true });
  assert.equal(plan.includeUpdaterArtifacts, false);
  assert.deepEqual(plan.configFiles, ["src-tauri/tauri.windows.offline.conf.json"]);
});

test("macOS Intel plan carries a distinct updater target", () => {
  const plan = getReleaseVariantPlan("macos-intel", { signUpdater: true });

  assert.equal(plan.platform, "macos");
  assert.equal(plan.updaterTarget, "darwin-x86_64");
  assert.equal(plan.includeUpdaterArtifacts, true);
});

test("resolveUpdaterBuildEnv strips updater config from non-updater builds", () => {
  const plan = getReleaseVariantPlan("windows-offline", { signUpdater: true });
  const resolved = resolveUpdaterBuildEnv(plan, {
    TAURI_SIGNING_PRIVATE_KEY: "private-key",
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "password",
    NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
    NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
  });

  assert.equal(resolved.TAURI_SIGNING_PRIVATE_KEY, undefined);
  assert.equal(resolved.TAURI_SIGNING_PRIVATE_KEY_PASSWORD, undefined);
  assert.equal(resolved.NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY, undefined);
  assert.equal(resolved.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS, undefined);
});

test("resolveUpdaterBuildEnv preserves signing env for updater-enabled builds", () => {
  const plan = getReleaseVariantPlan("linux", { signUpdater: true });
  const resolved = resolveUpdaterBuildEnv(plan, {
    TAURI_SIGNING_PRIVATE_KEY: "private-key",
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "password",
    NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
    GITHUB_REPOSITORY: "900Labs/900Project"
  });

  assert.equal(resolved.TAURI_SIGNING_PRIVATE_KEY, "private-key");
  assert.equal(resolved.TAURI_SIGNING_PRIVATE_KEY_PASSWORD, "password");
  assert.equal(resolved.NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY, "public-key");
  assert.equal(
    resolved.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS,
    "https://github.com/900Labs/900Project/releases/latest/download/latest.json"
  );
});

test("resolveUpdaterBuildEnv requires updater public key when signing is enabled", () => {
  const plan = getReleaseVariantPlan("linux", { signUpdater: true });

  assert.throws(
    () =>
      resolveUpdaterBuildEnv(plan, {
        TAURI_SIGNING_PRIVATE_KEY: "private-key",
        GITHUB_REPOSITORY: "900Labs/900Project"
      }),
    /NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY/
  );
});

test("resolveUpdaterBuildEnv derives latest.json endpoint from github repository", () => {
  const plan = getReleaseVariantPlan("linux", { signUpdater: true });
  const resolved = resolveUpdaterBuildEnv(plan, {
    TAURI_SIGNING_PRIVATE_KEY: "private-key",
    NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
    GITHUB_REPOSITORY: "900Labs/900Project"
  });

  assert.equal(
    resolved.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS,
    "https://github.com/900Labs/900Project/releases/latest/download/latest.json"
  );
});

test("resolveTauriBuildInvocation fails when a signed updater build has no endpoint source", () => {
  assert.throws(
    () =>
      resolveTauriBuildInvocation({
        variant: "linux",
        signUpdater: true,
        env: {
          TAURI_SIGNING_PRIVATE_KEY: "private-key",
          NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key"
        },
        platform: "linux"
      }),
    /GITHUB_REPOSITORY|NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS/
  );
});

test("resolveMacosNotarizationConfig requires macOS signing certificate inputs", () => {
  const plan = getReleaseVariantPlan("macos", { signUpdater: false });

  assert.throws(
    () =>
      resolveMacosNotarizationConfig(plan, {
        NOTARIZE_MACOS: "true",
        APPLE_ID: "dev@example.com",
        APPLE_PASSWORD: "app-password",
        APPLE_TEAM_ID: "TEAM123"
      }),
    /APPLE_CERTIFICATE/
  );
});

test("resolveMacosNotarizationConfig requires complete Apple ID auth", () => {
  const plan = getReleaseVariantPlan("macos", { signUpdater: false });

  assert.throws(
    () =>
      resolveMacosNotarizationConfig(plan, {
        NOTARIZE_MACOS: "true",
        APPLE_CERTIFICATE: "base64-certificate",
        APPLE_CERTIFICATE_PASSWORD: "certificate-password",
        APPLE_ID: "dev@example.com",
        APPLE_PASSWORD: "app-password"
      }),
    /APPLE_TEAM_ID/
  );
});

test("prepareReleaseBuildEnv strips macOS signing inputs from non-mac builds", () => {
  const plan = getReleaseVariantPlan("linux", { signUpdater: false });
  const prepared = prepareReleaseBuildEnv(plan, {
    NOTARIZE_MACOS: "true",
    APPLE_CERTIFICATE: "base64-certificate",
    APPLE_CERTIFICATE_PASSWORD: "certificate-password",
    APPLE_ID: "dev@example.com",
    APPLE_PASSWORD: "app-password",
    APPLE_TEAM_ID: "TEAM123",
    APPLE_API_KEY_CONTENT: "private-key"
  });

  assert.equal(prepared.childEnv.APPLE_CERTIFICATE, undefined);
  assert.equal(prepared.childEnv.APPLE_ID, undefined);
  assert.equal(prepared.childEnv.APPLE_API_KEY_CONTENT, undefined);
});

test("prepareReleaseBuildEnv materializes App Store Connect API key content", () => {
  const plan = getReleaseVariantPlan("macos", { signUpdater: false });
  const prepared = prepareReleaseBuildEnv(plan, {
    NOTARIZE_MACOS: "true",
    APPLE_CERTIFICATE: "base64-certificate",
    APPLE_CERTIFICATE_PASSWORD: "certificate-password",
    APPLE_API_KEY: "ABC123XYZ",
    APPLE_API_ISSUER: "issuer-id",
    APPLE_API_KEY_CONTENT: "-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----\n",
    APPLE_SIGNING_IDENTITY: "Developer ID Application: 900 Labs",
    APPLE_PROVIDER_SHORT_NAME: "NINELABS"
  });

  const keyPath = prepared.childEnv.APPLE_API_KEY_PATH;
  assert.ok(keyPath);
  assert.match(keyPath, /AuthKey_ABC123XYZ\.p8$/);
  assert.equal(
    fs.readFileSync(keyPath, "utf8"),
    "-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----\n"
  );
  assert.equal(prepared.childEnv.APPLE_SIGNING_IDENTITY, "Developer ID Application: 900 Labs");
  assert.equal(prepared.childEnv.APPLE_PROVIDER_SHORT_NAME, "NINELABS");

  prepared.cleanup();
  assert.equal(fs.existsSync(path.dirname(keyPath)), false);
});

test("prepareReleaseBuildEnv prefers API key content over an explicit API key path", () => {
  const plan = getReleaseVariantPlan("macos", { signUpdater: false });
  const prepared = prepareReleaseBuildEnv(plan, {
    NOTARIZE_MACOS: "true",
    APPLE_CERTIFICATE: "base64-certificate",
    APPLE_CERTIFICATE_PASSWORD: "certificate-password",
    APPLE_API_KEY: "ABC123XYZ",
    APPLE_API_ISSUER: "issuer-id",
    APPLE_API_KEY_CONTENT: "private-key-from-secret",
    APPLE_API_KEY_PATH: "/tmp/stale/AuthKey_ABC123XYZ.p8"
  });

  const keyPath = prepared.childEnv.APPLE_API_KEY_PATH;
  assert.notEqual(keyPath, "/tmp/stale/AuthKey_ABC123XYZ.p8");
  assert.equal(fs.readFileSync(keyPath, "utf8"), "private-key-from-secret");

  prepared.cleanup();
  assert.equal(fs.existsSync(path.dirname(keyPath)), false);
});

test("prepareReleaseBuildEnv preserves an explicit App Store Connect API key path", () => {
  const plan = getReleaseVariantPlan("macos", { signUpdater: false });
  const prepared = prepareReleaseBuildEnv(plan, {
    NOTARIZE_MACOS: "true",
    APPLE_CERTIFICATE: "base64-certificate",
    APPLE_CERTIFICATE_PASSWORD: "certificate-password",
    APPLE_API_KEY: "ABC123XYZ",
    APPLE_API_ISSUER: "issuer-id",
    APPLE_API_KEY_PATH: "/tmp/AuthKey_ABC123XYZ.p8"
  });

  assert.equal(prepared.childEnv.APPLE_API_KEY_PATH, "/tmp/AuthKey_ABC123XYZ.p8");
});

test("prepareReleaseBuildEnv removes temporary Apple key material after write failure", () => {
  const plan = getReleaseVariantPlan("macos", { signUpdater: false });
  let temporaryDirectory;
  assert.throws(
    () =>
      prepareReleaseBuildEnv(
        plan,
        {
          NOTARIZE_MACOS: "true",
          APPLE_CERTIFICATE: "base64-certificate",
          APPLE_CERTIFICATE_PASSWORD: "certificate-password",
          APPLE_API_KEY: "ABC123XYZ",
          APPLE_API_ISSUER: "issuer-id",
          APPLE_API_KEY_CONTENT: "private-key"
        },
        {
          writeFileSync(keyPath) {
            temporaryDirectory = path.dirname(keyPath);
            fs.writeFileSync(keyPath, "partial-key");
            throw new Error("injected Apple key write failure");
          }
        }
      ),
    /injected Apple key write failure/
  );
  assert.equal(fs.existsSync(temporaryDirectory), false);
});

test("offline Windows staging renames installers before upload", () => {
  const plan = getReleaseVariantPlan("windows-offline", { signUpdater: false });
  assert.equal(
    stageFileNameForPlan("900Project_0.1.0_x64-setup.exe", plan),
    "900Project_0.1.0_x64-setup-offline-webview2.exe"
  );
  assert.equal(
    stageFileNameForPlan("900Project_0.1.0_x64-setup.exe.sig", plan),
    "900Project_0.1.0_x64-setup-offline-webview2.exe.sig"
  );
});

test("collectReleaseArtifacts classifies online and offline Windows bundles", () => {
  withTempDirectory((root) => {
    writeFile(path.join(root, "nsis", "900Project_0.1.0_x64-setup.exe"));
    writeFile(path.join(root, "nsis", "900Project_0.1.0_x64-setup.exe.sig"), "signature");
    writeFile(path.join(root, "msi", "900Project_0.1.0_x64_en-US.msi"));
    writeFile(path.join(root, "msi", "900Project_0.1.0_x64_en-US.msi.sig"), "signature");
    writeFile(path.join(root, "nsis", "README.txt"), "ignored");

    const onlineArtifacts = collectReleaseArtifacts(
      root,
      getReleaseVariantPlan("windows-online", { signUpdater: true })
    );
    assert.deepEqual(
      onlineArtifacts.map((artifact) => ({
        kind: artifact.kind,
        staged: artifact.stagedFileName
      })),
      [
        { kind: "standard-bundle", staged: "900Project_0.1.0_x64_en-US.msi" },
        { kind: "updater-signature", staged: "900Project_0.1.0_x64_en-US.msi.sig" },
        { kind: "standard-bundle", staged: "900Project_0.1.0_x64-setup.exe" },
        { kind: "updater-signature", staged: "900Project_0.1.0_x64-setup.exe.sig" }
      ]
    );

    const offlineArtifacts = collectReleaseArtifacts(
      root,
      getReleaseVariantPlan("windows-offline", { signUpdater: false })
    );
    assert.deepEqual(
      offlineArtifacts.map((artifact) => artifact.stagedFileName),
      [
        "900Project_0.1.0_x64_en-US-offline-webview2.msi",
        "900Project_0.1.0_x64-setup-offline-webview2.exe"
      ]
    );
  });
});

test("createUpdaterReleaseManifest prefers the Windows NSIS updater path", () => {
  withTempDirectory((root) => {
    const linuxDir = path.join(root, "linux");
    const macosDir = path.join(root, "macos");
    const macosIntelDir = path.join(root, "macos-intel");
    const windowsDir = path.join(root, "windows-online");
    fs.mkdirSync(linuxDir, { recursive: true });
    fs.mkdirSync(macosDir, { recursive: true });
    fs.mkdirSync(macosIntelDir, { recursive: true });
    fs.mkdirSync(windowsDir, { recursive: true });

    const linuxSig = "900Project_0.1.0_x64.AppImage.sig";
    const macSig = "900Project_0.1.0_aarch64.app.tar.gz.sig";
    const macIntelSig = "900Project_0.1.0_x64.app.tar.gz.sig";
    const winExeSig = "900Project_0.1.0_x64-setup.exe.sig";
    const winMsiSig = "900Project_0.1.0_x64_en-US.msi.sig";

    fs.writeFileSync(path.join(root, linuxSig), "linux-signature\n");
    fs.writeFileSync(path.join(root, macSig), "mac-signature\n");
    fs.writeFileSync(path.join(root, macIntelSig), "mac-intel-signature\n");
    fs.writeFileSync(path.join(root, winExeSig), "windows-exe-signature\n");
    fs.writeFileSync(path.join(root, winMsiSig), "windows-msi-signature\n");
    for (const fileName of [
      "900Project_0.1.0_x64.AppImage",
      "900Project_0.1.0_aarch64.app.tar.gz",
      "900Project_0.1.0_x64.app.tar.gz",
      "900Project_0.1.0_x64-setup.exe",
      "900Project_0.1.0_x64_en-US.msi"
    ]) {
      fs.writeFileSync(path.join(root, fileName), `${fileName}\n`);
    }
    const artifact = (record) => ({
      ...record,
      sha256: sha256File(path.join(root, record.staged_file_name))
    });

    const payload = createUpdaterReleaseManifest(
      [
        {
          variant: "linux",
          artifacts: [
            artifact({
              kind: "standard-bundle",
              staged_file_name: "900Project_0.1.0_x64.AppImage",
              updater_target: "linux-x86_64"
            }),
            artifact({
              kind: "updater-signature",
              staged_file_name: linuxSig,
              subject_staged_file_name: "900Project_0.1.0_x64.AppImage",
              updater_target: "linux-x86_64"
            })
          ]
        },
        {
          variant: "macos",
          artifacts: [
            artifact({
              kind: "updater-bundle",
              staged_file_name: "900Project_0.1.0_aarch64.app.tar.gz",
              updater_target: "darwin-aarch64"
            }),
            artifact({
              kind: "updater-signature",
              staged_file_name: macSig,
              subject_staged_file_name: "900Project_0.1.0_aarch64.app.tar.gz",
              updater_target: "darwin-aarch64"
            })
          ]
        },
        {
          variant: "macos-intel",
          artifacts: [
            artifact({
              kind: "updater-bundle",
              staged_file_name: "900Project_0.1.0_x64.app.tar.gz",
              updater_target: "darwin-x86_64"
            }),
            artifact({
              kind: "updater-signature",
              staged_file_name: macIntelSig,
              subject_staged_file_name: "900Project_0.1.0_x64.app.tar.gz",
              updater_target: "darwin-x86_64"
            })
          ]
        },
        {
          variant: "windows-online",
          artifacts: [
            artifact({
              kind: "standard-bundle",
              staged_file_name: "900Project_0.1.0_x64-setup.exe",
              updater_target: "windows-x86_64"
            }),
            artifact({
              kind: "updater-signature",
              staged_file_name: winExeSig,
              subject_staged_file_name: "900Project_0.1.0_x64-setup.exe",
              updater_target: "windows-x86_64"
            }),
            artifact({
              kind: "standard-bundle",
              staged_file_name: "900Project_0.1.0_x64_en-US.msi",
              updater_target: "windows-x86_64"
            }),
            artifact({
              kind: "updater-signature",
              staged_file_name: winMsiSig,
              subject_staged_file_name: "900Project_0.1.0_x64_en-US.msi",
              updater_target: "windows-x86_64"
            })
          ]
        }
      ],
      {
        releaseTag: "v0.1.0",
        repo: "900Labs/900Project",
        notes: "Release notes",
        assetDirectory: root
      }
    );

    assert.equal(payload.version, "0.1.0");
    assert.equal(payload.notes, "Release notes");
    assert.deepEqual(payload.platforms["linux-x86_64"], {
      signature: "linux-signature",
      url: "https://github.com/900Labs/900Project/releases/download/v0.1.0/900Project_0.1.0_x64.AppImage"
    });
    assert.deepEqual(payload.platforms["darwin-aarch64"], {
      signature: "mac-signature",
      url: "https://github.com/900Labs/900Project/releases/download/v0.1.0/900Project_0.1.0_aarch64.app.tar.gz"
    });
    assert.deepEqual(payload.platforms["darwin-x86_64"], {
      signature: "mac-intel-signature",
      url: "https://github.com/900Labs/900Project/releases/download/v0.1.0/900Project_0.1.0_x64.app.tar.gz"
    });
    assert.deepEqual(payload.platforms["windows-x86_64"], {
      signature: "windows-exe-signature",
      url: "https://github.com/900Labs/900Project/releases/download/v0.1.0/900Project_0.1.0_x64-setup.exe"
    });
  });
});

test("resolveTauriBuildInvocation uses a shell-backed tauri.cmd launch on Windows", () => {
  const invocation = resolveTauriBuildInvocation({
    variant: "windows-offline",
    signUpdater: false,
    env: {},
    platform: "win32"
  });

  assert.equal(invocation.tauriBinary, path.join("node_modules", ".bin", "tauri.cmd"));
  assert.deepEqual(invocation.args, [
    "build",
    "--ci",
    "--config",
    "src-tauri/tauri.windows.offline.conf.json"
  ]);
  assert.equal(invocation.spawnOptions.shell, true);
  invocation.prepared.cleanup();
});

test("runBuildVariant surfaces spawn errors instead of failing silently", () => {
  assert.throws(
    () =>
      runBuildVariant({
        variant: "windows-online",
        signUpdater: false,
        env: {},
        platform: "win32",
        spawn: () => ({
          error: new Error("spawn tauri.cmd ENOENT"),
          status: null
        })
      }),
    /spawn tauri\.cmd ENOENT/
  );
});

test("runBuildVariant verifies the built Linux and Windows executable after Tauri succeeds", () => {
  for (const [variant, platform, name] of [
    ["linux", "linux", "nine-hundred-project"],
    ["windows-online", "win32", "nine-hundred-project.exe"]
  ]) {
    withTempDirectory((targetDirectory) => {
      const options = {
        variant,
        platform,
        signUpdater: false,
        env: { CARGO_TARGET_DIR: targetDirectory },
        spawn: () => ({ status: 0 })
      };
      const executable = path.join(targetDirectory, "release", name);
      writeFile(executable, "workspace_create\0workspace_open\0app_lock_unlock\0");
      assert.equal(runBuildVariant(options), 0);

      writeFile(executable, "usage: cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- smoke");
      assert.throws(() => runBuildVariant(options), /contains a maintenance CLI usage banner/);
    });
  }
});

test("runBuildVariant requires a macOS app bundle after Tauri succeeds", () => {
  withTempDirectory((targetDirectory) => {
    assert.throws(
      () => runBuildVariant({
        variant: "macos",
        platform: "darwin",
        signUpdater: false,
        env: { CARGO_TARGET_DIR: targetDirectory },
        spawn: () => ({ status: 0 })
      }),
      /missing the macOS app bundle/
    );
  });
});

test("stage-release-artifacts CLI accepts flag-based inputs", () => {
  withTempDirectory((root) => {
    const fixtures = createBundleFixtures(path.join(root, "bundles"), false);
    const outputDirectory = path.join(root, "release-downloads", "windows-offline");

    execFileSync(
      process.execPath,
      [
        "scripts/release/stage-release-artifacts.js",
        "--release-tag",
        "v0.1.0",
        "--variant",
        "windows-offline",
        "--bundle-root",
        fixtures["windows-offline"],
        "--output-dir",
        outputDirectory,
        "--sign-updater",
        "false"
      ],
      {
        cwd: process.cwd()
      }
    );

    assert.equal(
      fs.existsSync(path.join(outputDirectory, "release-manifest.json")),
      true
    );
    assert.equal(
      fs.existsSync(path.join(outputDirectory, "900Project_0.1.0_x64-setup-offline-webview2.exe")),
      true
    );
  });
});

test("stageReleaseArtifacts atomically replaces a managed output with a valid stage", () => {
  withTempDirectory((root) => {
    const bundleRoot = path.join(root, "bundle");
    const outputDirectory = path.join(root, "release-artifacts", "linux");
    writeFile(path.join(bundleRoot, "900Project.AppImage"), "appimage");
    writeFile(path.join(outputDirectory, "stale.txt"), "stale");

    const result = stageReleaseArtifacts({
      bundleRoot,
      outputDirectory,
      releaseTag: "v0.1.0",
      variant: "linux",
      signUpdater: false
    });

    assert.equal(fs.existsSync(path.join(outputDirectory, "stale.txt")), false);
    assert.equal(fs.existsSync(path.join(outputDirectory, "900Project.AppImage")), true);
    assert.equal(fs.existsSync(result.manifestPath), true);
  });
});

test("stageReleaseArtifacts rejects a macOS app containing an auxiliary CLI", () => {
  withTempDirectory((root) => {
    const bundleRoot = path.join(root, "bundle");
    const contents = path.join(bundleRoot, "900Project.app", "Contents");
    writeFile(path.join(bundleRoot, "dmg", "900Project_0.1.0_aarch64.dmg"), "dmg");
    writeFile(
      path.join(contents, "Info.plist"),
      "<plist><dict><key>CFBundleExecutable</key><string>compatibility-matrix</string></dict></plist>"
    );
    writeFile(path.join(contents, "MacOS", "compatibility-matrix"), "fixture");

    assert.throws(
      () =>
        stageReleaseArtifacts({
          bundleRoot,
          outputDirectory: path.join(root, "release-artifacts", "macos"),
          releaseTag: "v0.1.0",
          variant: "macos",
          signUpdater: false
        }),
      /must be nine-hundred-project; received compatibility-matrix/
    );
  });
});

test("stageReleaseArtifacts rejects source/output overlap and symlink paths", () => {
  withTempDirectory((root) => {
    const bundleRoot = path.join(root, "bundle");
    writeFile(path.join(bundleRoot, "900Project.AppImage"), "appimage");
    assert.throws(
      () =>
        stageReleaseArtifacts({
          bundleRoot,
          outputDirectory: bundleRoot,
          releaseTag: "v0.1.0",
          variant: "linux"
        }),
      /must not overlap/
    );
    const managedRoot = path.join(root, "managed-root");
    const nestedSource = path.join(managedRoot, "nested-source");
    writeFile(path.join(nestedSource, "900Project.AppImage"), "appimage");
    assert.throws(
      () =>
        stageReleaseArtifacts({
          bundleRoot: nestedSource,
          outputDirectory: managedRoot,
          releaseTag: "v0.1.0",
          variant: "linux"
        }),
      /must not overlap/
    );
    assert.throws(
      () =>
        stageReleaseArtifacts({
          bundleRoot,
          outputDirectory: path.join(bundleRoot, "output"),
          releaseTag: "v0.1.0",
          variant: "linux"
        }),
      /must not overlap/
    );

    const realParent = path.join(root, "real-parent");
    fs.mkdirSync(realParent);
    const linkedParent = path.join(root, "linked-parent");
    fs.symlinkSync(realParent, linkedParent, "dir");
    assert.throws(
      () =>
        stageReleaseArtifacts({
          bundleRoot,
          outputDirectory: path.join(linkedParent, "output"),
          releaseTag: "v0.1.0",
          variant: "linux"
        }),
      /symlink/
    );

    const linkedRoot = path.join(root, "linked-root");
    fs.symlinkSync(bundleRoot, linkedRoot, "dir");
    assert.throws(
      () =>
        stageReleaseArtifacts({
          bundleRoot: linkedRoot,
          outputDirectory: path.join(root, "safe-output"),
          releaseTag: "v0.1.0",
          variant: "linux"
        }),
      /symlink/
    );

    fs.symlinkSync(
      path.join(bundleRoot, "900Project.AppImage"),
      path.join(bundleRoot, "linked.AppImage")
    );
    assert.doesNotThrow(() =>
      collectReleaseArtifacts(bundleRoot, getReleaseVariantPlan("linux"))
    );

    writeFile(path.join(root, "outside-secret"), "secret");
    fs.symlinkSync(
      path.join(root, "outside-secret"),
      path.join(bundleRoot, "escaped.AppImage")
    );
    assert.throws(
      () => collectReleaseArtifacts(bundleRoot, getReleaseVariantPlan("linux")),
      /symlink/
    );
  });
});

test("staged file names reject traversal and nested paths", () => {
  for (const value of ["../secret", "nested/file.sig", "/tmp/secret", ".", ".."] ) {
    assert.throws(() => validateStagedFileName(value), /safe basename/);
  }
  assert.equal(validateStagedFileName("900Project_0.1.0_x64.AppImage.sig"), "900Project_0.1.0_x64.AppImage.sig");
});
