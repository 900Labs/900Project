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
    assert.deepEqual(calls[0][1], [
      "release",
      "view",
      fixture.releaseTag,
      "--json",
      "isDraft"
    ]);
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
    assert.equal(calls[2][1].includes("--clobber"), false);
    assert.equal(
      calls[2][1].includes(path.join(result.assetDirectory, "release-index.json")),
      true
    );
    assert.equal(
      calls[2][1].includes(path.join(result.assetDirectory, "release-evidence-ledger.json")),
      true
    );
  });
});

test("ensureDraftReleaseExists accepts only drafts and distinguishes auth errors", () => {
  const draftCalls = [];
  const draft = ensureDraftReleaseExists({
    releaseTag: "v0.1.0",
    execFile(command, args) {
      draftCalls.push([command, args]);
      return JSON.stringify({ isDraft: true });
    },
    cwd: process.cwd(),
    env: {}
  });
  assert.deepEqual(draft, { created: false, isDraft: true });
  assert.deepEqual(draftCalls[0][1], [
    "release",
    "view",
    "v0.1.0",
    "--json",
    "isDraft"
  ]);

  assert.throws(
    () =>
      ensureDraftReleaseExists({
        releaseTag: "v0.1.0",
        execFile() {
          return JSON.stringify({ isDraft: false });
        },
        env: {}
      }),
    /not a draft/
  );

  let authCalls = 0;
  assert.throws(
    () =>
      ensureDraftReleaseExists({
        releaseTag: "v0.1.0",
        execFile() {
          authCalls += 1;
          const error = new Error("authentication failed");
          error.stderr = "HTTP 401: Bad credentials";
          throw error;
        },
        env: {}
      }),
    /Unable to inspect draft release.*authentication failed/
  );
  assert.equal(authCalls, 1, "auth failures must not create a release");

  let ambiguousCalls = 0;
  assert.throws(
    () =>
      ensureDraftReleaseExists({
        releaseTag: "v0.1.0",
        execFile() {
          ambiguousCalls += 1;
          const error = new Error("authentication failed; release not found");
          error.stderr = "HTTP 403: permission denied";
          throw error;
        },
        env: {}
      }),
    /Unable to inspect draft release.*authentication failed/
  );
  assert.equal(ambiguousCalls, 1, "ambiguous auth/not-found failures must not create");

  assert.throws(
    () =>
      ensureDraftReleaseExists({
        releaseTag: "v0.1.0",
        execFile() {
          return "not-json";
        },
        env: {}
      }),
    /malformed gh JSON/
  );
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
