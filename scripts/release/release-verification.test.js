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
    const indexPath = path.join(fixture.assetDirectory, "release-index.json");
    const legacyIndex = JSON.parse(fs.readFileSync(indexPath, "utf8"));
    delete legacyIndex.release_scope;
    fs.writeFileSync(indexPath, JSON.stringify(legacyIndex));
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

test("verifyPublishedRelease verifies seven Windows and Linux packages with optional signatures", () => {
  for (const signUpdater of [false, true]) {
    withTempDirectory((rootDirectory) => {
      const releaseScope = "windows-linux";
      const fixture = buildPublishedFixture(rootDirectory, { releaseScope, signUpdater });
      const result = verifyPublishedRelease({
        ...fixture,
        releaseScope,
        repo: "900Labs/900Project",
        signUpdater
      });

      assert.deepEqual(result.variants, ["linux", "windows-offline", "windows-online"]);
      assert.equal(result.artifactCount, signUpdater ? 10 : 7);
      assert.deepEqual(result.updaterTargets, signUpdater ? ["linux-x86_64", "windows-x86_64"] : []);
    });
  }
});

test("Windows and Linux manifests reject missing, duplicate, or macOS variants", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    const { manifests, releaseTag } = buildPublishedFixture(path.join(rootDirectory, "scoped"), {
      releaseScope,
      signUpdater: false
    });
    const all = buildPublishedFixture(path.join(rootDirectory, "all"), { signUpdater: false });
    const macos = all.manifests.find((manifest) => manifest.variant === "macos");

    for (const candidates of [manifests.slice(1), [...manifests, manifests[0]], [...manifests, macos]]) {
      assert.throws(
        () => verifyReleaseManifests(candidates, { releaseTag, releaseScope }),
        /include exactly these variants: linux, windows-offline, windows-online/
      );
    }
  });
});

test("Windows and Linux manifests require exactly one package per format in each variant", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    const { manifests, releaseTag } = buildPublishedFixture(rootDirectory, { releaseScope, signUpdater: false });
    for (const [index, original] of manifests.entries()) {
      for (const artifact of original.artifacts) {
        const missing = structuredClone(manifests);
        missing[index].artifacts = original.artifacts.filter((candidate) => candidate !== artifact);
        assert.throws(
          () => verifyReleaseManifests(missing, { releaseTag, releaseScope }),
          /must include exactly one standard package for each format/
        );
      }
    }

    const linux = manifests.find((manifest) => manifest.variant === "linux");
    const extraName = "another-build.rpm";
    linux.artifacts.push({
      ...linux.artifacts.find((artifact) => artifact.file_name.endsWith(".rpm")),
      file_name: extraName,
      staged_file_name: extraName,
      source_relative_path: `rpm/${extraName}`
    });
    assert.throws(
      () => verifyReleaseManifests(manifests, { releaseTag, releaseScope }),
      /Manifest linux must include exactly one standard package for each format/
    );
  });
});

test("Windows and Linux manifests reserve the offline suffix for offline staging", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    const { manifests, releaseTag } = buildPublishedFixture(rootDirectory, { releaseScope, signUpdater: false });
    const online = manifests.find((manifest) => manifest.variant === "windows-online");
    const offline = manifests.find((manifest) => manifest.variant === "windows-offline");
    const originalStagedName = offline.artifacts[0].staged_file_name;
    offline.artifacts[0].staged_file_name = offline.artifacts[0].file_name;
    assert.throws(
      () => verifyReleaseManifests(manifests, { releaseTag, releaseScope }),
      /Offline Windows artifact .* must include the -offline-webview2 suffix/
    );
    offline.artifacts[0].staged_file_name = originalStagedName;

    const mixedName = "900Project-offline-webview2.exe";
    Object.assign(online.artifacts.find((artifact) => artifact.file_name.endsWith(".exe")), {
      file_name: mixedName,
      staged_file_name: mixedName,
      source_relative_path: `nsis/${mixedName}`
    });
    assert.throws(
      () => verifyReleaseManifests(manifests, { releaseTag, releaseScope }),
      /Windows source artifact .* must not contain the -offline-webview2 suffix/
    );
  });
});

test("scoped verification rejects extra macOS assets and inconsistent release indexes", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    const fixture = buildPublishedFixture(rootDirectory, { releaseScope, signUpdater: false });
    const options = { ...fixture, releaseScope };
    const macAssetPath = path.join(fixture.assetDirectory, "900Project_aarch64.dmg");
    fs.writeFileSync(macAssetPath, "unexpected macOS fixture");
    assert.throws(() => verifyPublishedRelease(options), /extras: 900Project_aarch64\.dmg/);
    fs.rmSync(macAssetPath);

    const indexPath = path.join(fixture.assetDirectory, "release-index.json");
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
    for (const release_scope of ["all", null, undefined]) {
      fs.writeFileSync(indexPath, JSON.stringify({ ...index, release_scope }));
      assert.throws(
        () => verifyPublishedRelease(options),
        /release-index\.json has release scope .*; expected windows-linux/
      );
    }
  });
});

test("scoped signed manifests reject a missing online installer signature", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    const { manifests, releaseTag } = buildPublishedFixture(rootDirectory, { releaseScope, signUpdater: true });
    const online = manifests.find((manifest) => manifest.variant === "windows-online");
    online.artifacts = online.artifacts.filter((artifact) => !artifact.staged_file_name.endsWith(".msi.sig"));
    assert.throws(
      () => verifyReleaseManifests(manifests, { releaseTag, releaseScope, signUpdater: true }),
      /Updater subject is missing its exact signature: .*\.msi/
    );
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

test("verify-publish-assets CLI reads the release scope from the environment or an explicit flag", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    const fixture = buildPublishedFixture(rootDirectory, { releaseScope, signUpdater: false });
    const env = {
      ...process.env,
      DOWNLOADS_ROOT: fixture.downloadsRoot,
      ASSET_DIRECTORY: fixture.assetDirectory,
      RELEASE_TAG: fixture.releaseTag,
      SIGN_UPDATER: "false"
    };
    const script = "scripts/release/verify-publish-assets.js";
    for (const [args, scope] of [[[], releaseScope], [["--release-scope", releaseScope], "all"]]) {
      const output = execFileSync(process.execPath, [script, ...args], {
        env: { ...env, RELEASE_SCOPE: scope },
        encoding: "utf8"
      });
      assert.match(output, /3 variants, 7 artifacts, updater disabled/);
    }
    assert.throws(
      () => execFileSync(process.execPath, [script, "--release-scope"], {
        env: { ...env, RELEASE_SCOPE: releaseScope },
        stdio: "pipe"
      }),
      /release scope/i
    );
  });
});
