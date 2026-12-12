import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import {
  buildStagedDownloadsFixture,
  withTempDirectory,
  writeFile
} from "./release-test-fixtures.js";
import { sha256File } from "./release-artifacts.js";
import {
  ensureDraftReleaseExists,
  prepareReleasePublishDirectory,
  publishReleaseAssets,
  validateReleaseUploadSet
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

    assert.equal(result.variantCount, 5);
    assert.equal(result.updaterEnabled, true);
    assert.equal(fs.existsSync(path.join(assetDirectory, "release-index.json")), true);
    assert.equal(fs.existsSync(path.join(assetDirectory, "latest.json")), true);
    assert.equal(fs.existsSync(path.join(assetDirectory, "release-evidence-ledger.json")), true);
    const latest = JSON.parse(fs.readFileSync(path.join(assetDirectory, "latest.json"), "utf8"));
    for (const [target, arch, signature] of [
      ["darwin-aarch64", "aarch64", "mac-signature"],
      ["darwin-x86_64", "x64", "mac-intel-signature"]
    ]) {
      const archive = `900Project_${arch}.app.tar.gz`;
      assert.equal(path.basename(latest.platforms[target].url), archive);
      assert.equal(latest.platforms[target].signature, signature);
      assert.equal(fs.readFileSync(path.join(assetDirectory, `${archive}.sig`), "utf8").trim(), signature);
    }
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

    assert.equal(result.variantCount, 5);
    assert.equal(fs.readFileSync(latestPath, "utf8"), before);
  });
});

const RELEASE_REPO = "900Labs/900Project";
const REVIEWED_SHA = "1".repeat(40);
const RELEASE_ID = 42;

function gitHubFixture({ existingRelease, tagRef, annotatedTag, listError } = {}) {
  const calls = [];
  let release = existingRelease;
  const execFile = (command, args) => {
    calls.push([command, args]);
    if (command === "git") {
      assert.deepEqual(args, ["rev-parse", "HEAD"]);
      return REVIEWED_SHA + "\n";
    }

    assert.equal(command, "gh");
    assert.equal(args[0], "api");
    const [, endpoint] = args;
    const releasesEndpoint = `repos/${RELEASE_REPO}/releases`;
    if (endpoint === releasesEndpoint + "?per_page=100") {
      if (listError) {
        throw listError;
      }
      return JSON.stringify([release ? [release] : []]);
    }
    if (endpoint === `repos/${RELEASE_REPO}/git/ref/tags/v0.1.0`) {
      if (tagRef) {
        return JSON.stringify(tagRef);
      }
      const missing = new Error("not found");
      missing.stderr = "gh: Not Found (HTTP 404)\n";
      throw missing;
    }
    if (annotatedTag && endpoint === `repos/${RELEASE_REPO}/git/tags/${tagRef?.object.sha}`) {
      return JSON.stringify(annotatedTag);
    }
    if (endpoint === releasesEndpoint) {
      assert.equal(args.includes("draft=true"), true);
      assert.equal(args.includes("tag_name=v0.1.0"), true);
      assert.equal(args.includes(`target_commitish=${REVIEWED_SHA}`), true);
      release = {
        id: RELEASE_ID,
        tag_name: "v0.1.0",
        target_commitish: REVIEWED_SHA,
        draft: true,
        assets: []
      };
      return JSON.stringify(release);
    }
    if (endpoint === `${releasesEndpoint}/${RELEASE_ID}`) {
      return JSON.stringify(release);
    }
    const assetFile = args[args.indexOf("--input") + 1];
    const assetName = path.basename(assetFile);
    assert.equal(
      endpoint,
      `https://uploads.github.com/${releasesEndpoint}/${RELEASE_ID}/assets?name=${encodeURIComponent(assetName)}`
    );
    const asset = {
      name: assetName,
      state: "uploaded",
      digest: `sha256:${sha256File(assetFile)}`
    };
    release.assets.push(asset);
    return JSON.stringify(asset);
  };
  return { calls, execFile };
}

function withPublishFixture(run, releaseScope = "all") {
  withTempDirectory((rootDirectory) => {
    writeFile(path.join(rootDirectory, "package.json"), '{"version":"0.1.0"}');
    writeFile(path.join(rootDirectory, "src-tauri", "tauri.conf.json"), '{"version":"0.1.0"}');
    writeFile(path.join(rootDirectory, "src-tauri", "Cargo.toml"), '[package]\nversion = "0.1.0"\n');
    const fixture = buildStagedDownloadsFixture(rootDirectory, { releaseScope, signUpdater: false });
    run({
      cwd: rootDirectory,
      env: { GITHUB_SHA: REVIEWED_SHA },
      targetSha: REVIEWED_SHA,
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory: path.join(rootDirectory, "release-publish"),
      generatedAt: "2026-12-10T00:00:00.000Z",
      releaseTag: fixture.releaseTag,
      releaseScope,
      repo: RELEASE_REPO,
      signUpdater: false,
      publish: true
    });
  });
}

test("publishing uploads verified assets to a draft tied to the reviewed SHA and resumes matching uploads", () => {
  withPublishFixture((options) => {
    const { execFile, calls } = gitHubFixture();
    const result = publishReleaseAssets({ ...options, execFile });

    assert.equal(result.published, true);
    assert.equal(result.releaseCreated, true);
    assert.equal(result.uploadedFiles.includes(path.join(result.assetDirectory, "release-index.json")), true);
    assert.equal(
      result.uploadedFiles.includes(path.join(result.assetDirectory, "release-evidence-ledger.json")),
      true
    );
    assert.equal(calls.filter(([, args]) => args.includes("--input")).length, result.uploadedFiles.length);

    const rerun = publishReleaseAssets({
      ...options,
      execFile,
      skipCollect: true,
      skipUpdaterManifest: true,
      generatedAt: "2026-12-10T01:00:00.000Z"
    });
    assert.equal(rerun.releaseCreated, false);
    assert.deepEqual(rerun.uploadedFiles, []);
    assert.equal(calls.filter(([, args]) => args.includes("--input")).length, result.uploadedFiles.length);
  });
});

test("Windows and Linux publishing uploads seven packages and scoped evidence", () => {
  withPublishFixture((options) => {
    const { execFile } = gitHubFixture();
    const result = publishReleaseAssets({ ...options, execFile });

    assert.equal(result.published, true);
    assert.equal(result.artifactCount, 7);
    assert.equal(result.uploadedFiles.length, 9);
    const packageNames = result.uploadedFiles.map((file) => path.basename(file))
      .filter((name) => !name.endsWith(".json"));
    assert.deepEqual(packageNames.map((name) => path.extname(name)).sort(), [
      ".AppImage", ".deb", ".exe", ".exe", ".msi", ".msi", ".rpm"
    ]);
    assert.deepEqual(
      packageNames.filter((name) => name.includes("-offline-webview2")).map((name) => path.extname(name)).sort(),
      [".exe", ".msi"]
    );
    for (const metadata of ["release-index.json", "release-evidence-ledger.json"]) {
      const payload = JSON.parse(fs.readFileSync(path.join(result.assetDirectory, metadata), "utf8"));
      assert.equal(payload.release_scope, "windows-linux");
    }
  }, "windows-linux");
});

test("Windows and Linux publishing rejects a draft that already includes macOS assets", () => {
  withPublishFixture((options) => {
    const { execFile, calls } = gitHubFixture({
      existingRelease: {
        id: RELEASE_ID,
        tag_name: options.releaseTag,
        target_commitish: REVIEWED_SHA,
        draft: true,
        assets: [{ name: "900Project_aarch64.dmg", state: "uploaded" }]
      }
    });
    assert.throws(
      () => publishReleaseAssets({ ...options, execFile }),
      /contains an unexpected asset or digest: 900Project_aarch64\.dmg/
    );
    assert.equal(calls.some(([, args]) => args.includes("POST")), false);
  }, "windows-linux");
});

test("Windows and Linux upload validation rejects stale or invalid ledger scope", () => {
  withPublishFixture((options) => {
    const result = prepareReleasePublishDirectory(options);
    const ledger = JSON.parse(fs.readFileSync(result.releaseEvidenceLedgerPath, "utf8"));
    for (const release_scope of ["all", null, undefined]) {
      fs.writeFileSync(result.releaseEvidenceLedgerPath, JSON.stringify({ ...ledger, release_scope }));
      assert.throws(
        () => validateReleaseUploadSet(options),
        /Release evidence ledger scope .* does not match windows-linux/
      );
    }
  }, "windows-linux");
});

test("publishing rejects version or workflow SHA mismatches before inspecting GitHub", () => {
  withPublishFixture((options) => {
    const { execFile, calls } = gitHubFixture();
    assert.throws(
      () => publishReleaseAssets({ ...options, releaseTag: "v0.1.1", execFile }),
      /Release versions must all equal 0\.1\.1/
    );
    assert.throws(
      () => publishReleaseAssets({ ...options, targetSha: "2".repeat(40), execFile }),
      /must equal the workflow SHA/
    );
    assert.throws(
      () => publishReleaseAssets({ ...options, env: {}, targetSha: "2".repeat(40), execFile }),
      /must equal the checkout SHA/
    );
    assert.deepEqual(calls, [["git", ["rev-parse", "HEAD"]]]);
  });
});

test("draft inspection fails closed for public releases, unrelated drafts or tags, and GitHub errors", () => {
  const options = { releaseTag: "v0.1.0", repo: RELEASE_REPO, targetSha: REVIEWED_SHA, env: {} };
  const draft = { id: RELEASE_ID, draft: true, tag_name: "v0.1.0", target_commitish: REVIEWED_SHA, assets: [] };
  const authError = new Error("authentication failed");
  authError.stderr = "gh: Bad credentials (HTTP 401)";
  for (const [fixture, failure] of [
    [{ existingRelease: { ...draft, draft: false } }, /already public/],
    [{ existingRelease: { ...draft, target_commitish: "main" } }, /does not target/],
    [{ tagRef: { ref: "refs/tags/v0.1.0", object: { type: "commit", sha: "2".repeat(40) } } }, /does not resolve/],
    [{ listError: authError }, /Bad credentials/]
  ]) {
    const { execFile, calls } = gitHubFixture(fixture);
    assert.throws(() => ensureDraftReleaseExists({ ...options, execFile }), failure);
    assert.equal(calls.some(([, args]) => args.includes("POST")), false);
  }
  assert.throws(
    () => ensureDraftReleaseExists({ ...options, execFile: () => "not-json" }),
    /malformed JSON/
  );

  const { execFile, calls } = gitHubFixture({
    existingRelease: draft,
    tagRef: { ref: "refs/tags/v0.1.0", object: { type: "tag", sha: "2".repeat(40) } },
    annotatedTag: { object: { type: "commit", sha: REVIEWED_SHA } }
  });
  assert.deepEqual(ensureDraftReleaseExists({ ...options, execFile }), { created: false, id: RELEASE_ID, assets: [] });
  assert.equal(calls.some(([, args]) => args.includes("POST")), false);
});

test("publishing refuses to mix assets from another build into an existing draft", () => {
  withPublishFixture((options) => {
    const { execFile, calls } = gitHubFixture({
      existingRelease: {
        id: RELEASE_ID,
        draft: true,
        tag_name: "v0.1.0",
        target_commitish: REVIEWED_SHA,
        assets: [{ name: "release-index.json", state: "uploaded", digest: `sha256:${"0".repeat(64)}` }]
      }
    });
    assert.throws(
      () => publishReleaseAssets({ ...options, execFile }),
      /unexpected asset or digest: release-index\.json/
    );
    assert.equal(calls.some(([, args]) => args.includes("POST")), false);
  });
});

test("release upload allowlist rejects extras, missing files, digest drift, and duplicates", () => {
  const runMutation = (mutate, matcher) => {
    withTempDirectory((rootDirectory) => {
      const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: false });
      const assetDirectory = path.join(rootDirectory, "release-publish");
      prepareReleasePublishDirectory({
        downloadsRoot: fixture.downloadsRoot,
        assetDirectory,
        releaseTag: fixture.releaseTag,
        repo: "900Labs/900Project",
        signUpdater: false
      });
      mutate({ fixture, assetDirectory });
      assert.throws(
        () =>
          validateReleaseUploadSet({
            releaseTag: fixture.releaseTag,
            assetDirectory,
            downloadsRoot: fixture.downloadsRoot,
            repo: "900Labs/900Project",
            signUpdater: false
          }),
        matcher
      );
    });
  };

  runMutation(
    ({ assetDirectory }) => fs.writeFileSync(path.join(assetDirectory, "extra.txt"), "extra"),
    /allowlist mismatch.*extras: extra\.txt/
  );
  runMutation(({ assetDirectory }) => {
    const index = JSON.parse(fs.readFileSync(path.join(assetDirectory, "release-index.json")));
    const fileName = index.manifests[0].artifacts[0].staged_file_name;
    fs.rmSync(path.join(assetDirectory, fileName));
  }, /Published asset is missing/);
  runMutation(({ assetDirectory }) => {
    const index = JSON.parse(fs.readFileSync(path.join(assetDirectory, "release-index.json")));
    const fileName = index.manifests[0].artifacts[0].staged_file_name;
    fs.appendFileSync(path.join(assetDirectory, fileName), "drift");
  }, /size|sha256/);
  runMutation(({ fixture }) => {
    const manifestPath = path.join(
      fixture.downloadsRoot,
      "linux",
      "release-manifest.json"
    );
    const manifest = JSON.parse(fs.readFileSync(manifestPath));
    manifest.artifacts.push({ ...manifest.artifacts[0] });
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }, /duplicate staged file/);
});

test("failed publish preparation preserves the prior known-good directory", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: false });
    const assetDirectory = path.join(rootDirectory, "release-publish");
    prepareReleasePublishDirectory({
      downloadsRoot: fixture.downloadsRoot,
      assetDirectory,
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: false
    });
    const before = new Map(
      fs.readdirSync(assetDirectory).map((fileName) => [
        fileName,
        fs.readFileSync(path.join(assetDirectory, fileName))
      ])
    );
    const manifestPath = path.join(
      fixture.downloadsRoot,
      "linux",
      "release-manifest.json"
    );
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    manifest.artifacts[0].sha256 = "0".repeat(64);
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

    assert.throws(
      () =>
        prepareReleasePublishDirectory({
          downloadsRoot: fixture.downloadsRoot,
          assetDirectory,
          releaseTag: fixture.releaseTag,
          repo: "900Labs/900Project",
          signUpdater: false
        }),
      /sha256/
    );
    assert.deepEqual(fs.readdirSync(assetDirectory).sort(), [...before.keys()].sort());
    for (const [fileName, bytes] of before) {
      assert.deepEqual(fs.readFileSync(path.join(assetDirectory, fileName)), bytes);
    }
  });
});

test("publish preparation rejects overlapping, aliased, and symlinked roots before mutation", () => {
  withTempDirectory((rootDirectory) => {
    const fixture = buildStagedDownloadsFixture(rootDirectory, { signUpdater: false });
    const common = {
      releaseTag: fixture.releaseTag,
      repo: "900Labs/900Project",
      signUpdater: false
    };
    for (const assetDirectory of [
      fixture.downloadsRoot,
      path.join(fixture.downloadsRoot, "nested-publish"),
      rootDirectory
    ]) {
      assert.throws(
        () =>
          prepareReleasePublishDirectory({
            downloadsRoot: fixture.downloadsRoot,
            assetDirectory,
            ...common
          }),
        /must not overlap/
      );
    }

    const linkedDownloads = path.join(rootDirectory, "linked-downloads");
    fs.symlinkSync(fixture.downloadsRoot, linkedDownloads, "dir");
    assert.throws(
      () =>
        prepareReleasePublishDirectory({
          downloadsRoot: linkedDownloads,
          assetDirectory: path.join(rootDirectory, "safe-publish"),
          ...common
        }),
      /symlink/
    );

    const realParent = path.join(rootDirectory, "real-publish-parent");
    fs.mkdirSync(realParent);
    const linkedParent = path.join(rootDirectory, "linked-publish-parent");
    fs.symlinkSync(realParent, linkedParent, "dir");
    assert.throws(
      () =>
        prepareReleasePublishDirectory({
          downloadsRoot: fixture.downloadsRoot,
          assetDirectory: path.join(linkedParent, "publish"),
          ...common
        }),
      /symlink/
    );
    assert.equal(fs.existsSync(path.join(realParent, "publish")), false);
  });
});

test("skipCollect rejects updater and ledger symlinks without touching outside sentinels", () => {
  for (const protectedFile of ["latest.json", "release-evidence-ledger.json"]) {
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
      const sentinelPath = path.join(rootDirectory, `${protectedFile}.sentinel`);
      fs.writeFileSync(sentinelPath, "outside-sentinel");
      const protectedPath = path.join(assetDirectory, protectedFile);
      fs.rmSync(protectedPath);
      fs.symlinkSync(sentinelPath, protectedPath);

      assert.throws(
        () =>
          prepareReleasePublishDirectory({
            downloadsRoot: fixture.downloadsRoot,
            assetDirectory,
            releaseTag: fixture.releaseTag,
            repo: "900Labs/900Project",
            signUpdater: true,
            skipCollect: true,
            skipUpdaterManifest: true
          }),
        /symlink/
      );
      assert.equal(fs.readFileSync(sentinelPath, "utf8"), "outside-sentinel");
      assert.equal(fs.lstatSync(protectedPath).isSymbolicLink(), true);
    });
  }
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

test("release-publish-assets CLI prepares Windows and Linux packages by flag or environment", () => {
  withTempDirectory((rootDirectory) => {
    const releaseScope = "windows-linux";
    const fixture = buildStagedDownloadsFixture(rootDirectory, { releaseScope, signUpdater: false });
    const env = {
      ...process.env,
      DOWNLOADS_ROOT: fixture.downloadsRoot,
      ASSET_DIRECTORY: path.join(rootDirectory, "release-publish"),
      RELEASE_TAG: fixture.releaseTag,
      GITHUB_REPOSITORY: RELEASE_REPO,
      SIGN_UPDATER: "false",
      PUBLISH_RELEASE: "false"
    };
    const script = "scripts/release/release-publish-assets.js";
    for (const [args, scope] of [[[], releaseScope], [["--release-scope=windows-linux"], "all"]]) {
      const output = execFileSync(process.execPath, [script, ...args], {
        env: { ...env, RELEASE_SCOPE: scope },
        encoding: "utf8"
      });
      assert.match(output, /3 variants, 7 artifacts, updater disabled/);
    }
    assert.throws(
      () => execFileSync(process.execPath, [script, "--release-scope=macos"], {
        env: { ...env, RELEASE_SCOPE: releaseScope },
        stdio: "pipe"
      }),
      /release scope/i
    );
  });
});
