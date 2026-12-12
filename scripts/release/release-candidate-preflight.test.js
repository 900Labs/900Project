import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { releaseMatrix, releaseVariantsForScope } from "./release-scope.js";
import { collectWorkflowStepsFromYaml, parseWorkflowYaml } from "./workflow-yaml.js";
import {
  REQUIRED_PUBLIC_METADATA_FILES,
  buildReleaseCandidatePreflightReport,
  collectWorkflowDispatchInputs,
  verifyReleaseVersions,
  verifyReleaseWorkflow
} from "./release-candidate-preflight.js";

function withTempRepo(callback) {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "900project-rc-preflight-"));
  try {
    writeFixtureRepo(repoRoot);
    return callback(repoRoot);
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
}

function writeFile(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

function writeFixtureRepo(repoRoot) {
  writeFile(
    path.join(repoRoot, "package.json"),
    `${JSON.stringify({ name: "900project", version: "0.1.0", type: "module" }, null, 2)}\n`
  );
  writeFile(
    path.join(repoRoot, "src-tauri", "tauri.conf.json"),
    `${JSON.stringify({ productName: "900Project", version: "0.1.0" }, null, 2)}\n`
  );
  writeFile(
    path.join(repoRoot, "src-tauri", "Cargo.toml"),
    `[package]
name = "nine-hundred-project"
version = "0.1.0"
edition = "2021"
`
  );
  writeFile(
    path.join(repoRoot, ".github", "workflows", "release.yml"),
    `name: Release

on:
  workflow_dispatch:
    inputs:
      release_tag:
        required: true
        type: string
      release_scope:
        required: true
        type: choice
        default: windows-linux
        options: [windows-linux, all]
      publish_release:
        required: false
        type: boolean
      sign_updater:
        required: false
        type: boolean
      notarize_macos:
        required: false
        type: boolean

jobs:
  publish-release:
    steps:
      - name: Prepare and verify published release assets
        run: node scripts/release/release-publish-assets.js
`
  );

  for (const relativePath of REQUIRED_PUBLIC_METADATA_FILES) {
    writeFile(path.join(repoRoot, relativePath), `${relativePath}\n`);
  }
}

function passingBoundaryVerifier() {
  return {
    status: "ok",
    checks: [{ id: "fixture-boundary", status: "ok" }]
  };
}

function failingBoundaryVerifier() {
  return {
    status: "failed",
    checks: [{ id: "fixture-boundary", status: "failed", message: "fixture failure" }]
  };
}

function gitCommandRunner({
  gitUnavailable = false,
  localTagExists = false,
  remoteTagExists = false,
  remoteTagError = false
} = {}) {
  return (command, args) => {
    if (command !== "git") {
      return { status: 127, stdout: "", stderr: `${command} unavailable` };
    }
    if (args[0] === "--version") {
      if (gitUnavailable) {
        return { status: 127, stdout: "", stderr: "git unavailable" };
      }
      return { status: 0, stdout: "git version 2.50.0\n", stderr: "" };
    }
    if (args[0] === "rev-parse") {
      return {
        status: localTagExists ? 0 : 1,
        stdout: localTagExists ? "fixture-sha\n" : "",
        stderr: ""
      };
    }
    if (args[0] === "ls-remote") {
      if (remoteTagError) {
        return { status: 128, stdout: "", stderr: "could not read from remote" };
      }
      return {
        status: 0,
        stdout: remoteTagExists ? "fixture-sha\trefs/tags/v0.1.0\n" : "",
        stderr: ""
      };
    }
    return { status: 1, stdout: "", stderr: `unexpected git args ${args.join(" ")}` };
  };
}

function runPreflight(repoRoot, overrides = {}) {
  return buildReleaseCandidatePreflightReport({
    repoRoot,
    visibility: "public",
    commandRunner: gitCommandRunner(),
    boundaryVerifier: passingBoundaryVerifier,
    ...overrides
  });
}

function getCheck(report, id) {
  const check = report.checks.find((candidate) => candidate.id === id);
  assert.ok(check, `missing check ${id}`);
  return check;
}

test("release candidate preflight succeeds for a ready fixture repo", () => {
  withTempRepo((repoRoot) => {
    const report = runPreflight(repoRoot);

    assert.equal(report.status, "ok");
    assert.equal(report.releaseTag, "v0.1.0");
    assert.equal(Object.hasOwn(report, "repoRoot"), false);
    assert.equal(getCheck(report, "release-versions").status, "ok");
    assert.equal(getCheck(report, "git-tags").status, "ok");
    assert.equal(getCheck(report, "public-metadata").status, "ok");
    assert.equal(getCheck(report, "release-workflow").status, "ok");
    assert.equal(getCheck(report, "release-boundary").status, "ok");
    assert.equal(getCheck(report, "github-visibility").status, "ok");
  });
});

test("release matrix uses explicit platform sets and rejects incompatible inputs", () => {
  assert.deepEqual(releaseMatrix("windows-linux", false).include, [
    { variant: "linux", os: "ubuntu-24.04" },
    { variant: "windows-offline", os: "windows-2022" },
    { variant: "windows-online", os: "windows-2022" }
  ]);
  const all = releaseMatrix("all", true).include;
  assert.equal(all.length, 5);
  assert.deepEqual(all.map((job) => job.variant), releaseVariantsForScope());
  assert.deepEqual(all.filter(({ os }) => os.startsWith("macos")), [
    { variant: "macos", os: "macos-15" },
    { variant: "macos-intel", os: "macos-15-intel" }
  ]);
  for (const invalid of ["macos", "linux", "ALL", "", null, undefined]) {
    assert.throws(() => releaseMatrix(invalid, false), /release scope/i);
  }
  assert.throws(() => releaseMatrix("windows-linux", true), /notarization/);
});

test("dispatch scope reaches the matrix, both publish passes and the witness", () => {
  const yaml = fs.readFileSync(".github/workflows/release.yml", "utf8");
  const workflow = parseWorkflowYaml(yaml);
  const scope = workflow.on.workflow_dispatch.inputs.release_scope;
  assert.equal(scope.type, "choice");
  assert.equal(scope.default, "windows-linux");
  assert.deepEqual(scope.options, ["windows-linux", "all"]);
  const validate = workflow.jobs["validate-version"];
  const select = validate.steps.find((step) => step.id === "scope");
  assert.equal(select.run, "node scripts/release/release-scope.js");
  assert.equal(select.env.RELEASE_SCOPE, "${{ inputs.release_scope }}");
  assert.equal(select.env.NOTARIZE_MACOS, "${{ inputs.notarize_macos }}");
  assert.equal(validate.outputs.matrix, "${{ steps.scope.outputs.matrix }}");
  assert.equal(
    workflow.jobs["desktop-build"].strategy.matrix,
    "${{ fromJSON(needs.validate-version.outputs.matrix) }}"
  );
  const steps = collectWorkflowStepsFromYaml(yaml).filter((step) =>
    /release-(publish-assets|witness-pack)\.js/.test(step.run)
  );
  assert.equal(steps.length, 3);
  for (const step of steps) {
    assert.equal(step.env.RELEASE_SCOPE, "${{ inputs.release_scope }}");
  }
});

test("workflow dispatch input detection follows the inputs block instead of absolute indentation", () => {
  const workflowText = `name: Release

on:
    workflow_dispatch:
      inputs:
        release_tag:
          required: true
        publish_release:
          required: false
        sign_updater:
          required: false
        notarize_macos:
          required: false
`;

  assert.deepEqual(collectWorkflowDispatchInputs(workflowText), [
    "release_tag",
    "publish_release",
    "sign_updater",
    "notarize_macos"
  ]);
});

test("candidate workflow validation recognizes quoted and continued Node script paths", () => {
  withTempRepo((repoRoot) => {
    const workflowPath = path.join(repoRoot, ".github", "workflows", "release.yml");
    const original = fs.readFileSync(workflowPath, "utf8");
    fs.writeFileSync(
      workflowPath,
      original.replace(
        "run: node scripts/release/release-publish-assets.js",
        'run: node "scripts/release/release-publish-assets.js"'
      )
    );
    assert.equal(verifyReleaseWorkflow({ repoRoot }).status, "ok");

    fs.writeFileSync(
      workflowPath,
      original.replace(
        "run: node scripts/release/release-publish-assets.js",
        "run: |\n          node \\\n            scripts/release/release-publish-assets.js"
      )
    );
    assert.equal(verifyReleaseWorkflow({ repoRoot }).status, "ok");

    fs.writeFileSync(
      workflowPath,
      original.replace(
        "run: node scripts/release/release-publish-assets.js",
        "run: |\n          node \\\n            scripts/release/missing-publish.js"
      )
    );
    assert.equal(verifyReleaseWorkflow({ repoRoot }).status, "failed");
  });
});

test("candidate workflow validation recognizes subshell and option-prefixed Node scripts", () => {
  withTempRepo((repoRoot) => {
    const workflowPath = path.join(repoRoot, ".github", "workflows", "release.yml");
    const original = fs.readFileSync(workflowPath, "utf8");
    for (const command of [
      "(node scripts/release/release-publish-assets.js)",
      "node --require dotenv/config scripts/release/release-publish-assets.js",
      "node --loader ts-node/esm scripts/release/release-publish-assets.js"
    ]) {
      fs.writeFileSync(
        workflowPath,
        original.replace(
          "node scripts/release/release-publish-assets.js",
          command
        )
      );
      assert.equal(verifyReleaseWorkflow({ repoRoot }).status, "ok");
    }

    for (const command of [
      "(node scripts/release/missing-subshell.js)",
      "node --require dotenv/config scripts/release/missing-require.js",
      "node --loader ts-node/esm scripts/release/missing-loader.js"
    ]) {
      fs.writeFileSync(
        workflowPath,
        original.replace(
          "node scripts/release/release-publish-assets.js",
          command
        )
      );
      assert.equal(verifyReleaseWorkflow({ repoRoot }).status, "failed");
    }
  });
});

test("candidate workflow validation recognizes wrapper-prefixed and grouped Node scripts", () => {
  withTempRepo((repoRoot) => {
    const workflowPath = path.join(repoRoot, ".github", "workflows", "release.yml");
    const original = fs.readFileSync(workflowPath, "utf8");
    for (const command of [
      "env FOO=bar node scripts/release/release-publish-assets.js",
      "command node scripts/release/release-publish-assets.js",
      "exec node scripts/release/release-publish-assets.js",
      '"{ node scripts/release/release-publish-assets.js; }"',
      "builtin command node scripts/release/release-publish-assets.js"
    ]) {
      fs.writeFileSync(
        workflowPath,
        original.replace("node scripts/release/release-publish-assets.js", command)
      );
      assert.equal(verifyReleaseWorkflow({ repoRoot }).status, "ok");
    }

    for (const command of [
      "env FOO=bar node scripts/release/missing-env.js",
      "command node scripts/release/missing-command.js",
      "exec node scripts/release/missing-exec.js",
      '"{ node scripts/release/missing-brace.js; }"',
      "builtin command node scripts/release/missing-builtin.js"
    ]) {
      fs.writeFileSync(
        workflowPath,
        original.replace("node scripts/release/release-publish-assets.js", command)
      );
      assert.equal(verifyReleaseWorkflow({ repoRoot }).status, "failed");
    }
  });
});

test("release version check fails on version mismatch and tag mismatch", () => {
  withTempRepo((repoRoot) => {
    const packagePath = path.join(repoRoot, "package.json");
    const manifest = JSON.parse(fs.readFileSync(packagePath, "utf8"));
    manifest.version = "0.1.1";
    fs.writeFileSync(packagePath, `${JSON.stringify(manifest, null, 2)}\n`);

    const versionCheck = verifyReleaseVersions({ repoRoot, releaseTag: "v0.1.0" });
    assert.equal(versionCheck.status, "failed");
    assert.equal(versionCheck.versions["package.json"], "0.1.1");

    const tagMismatchCheck = verifyReleaseVersions({ repoRoot, releaseTag: "v0.2.0" });
    assert.equal(tagMismatchCheck.status, "failed");
    assert.equal(tagMismatchCheck.expectedVersion, "0.2.0");
    assert.equal(verifyReleaseVersions({ repoRoot, releaseTag: "0.1.1" }).status, "failed");
    assert.equal(runPreflight(repoRoot).releaseTag, "v0.1.1");
  });
});

test("release candidate preflight fails when git is unavailable", () => {
  withTempRepo((repoRoot) => {
    const report = runPreflight(repoRoot, {
      commandRunner: gitCommandRunner({ gitUnavailable: true })
    });

    assert.equal(report.status, "failed");
    assert.equal(getCheck(report, "git-tags").status, "failed");
    assert.match(getCheck(report, "git-tags").reason, /git unavailable/);
  });
});

test("release candidate preflight fails when the release tag already exists", () => {
  withTempRepo((repoRoot) => {
    const report = runPreflight(repoRoot, {
      commandRunner: gitCommandRunner({ localTagExists: true })
    });

    assert.equal(report.status, "failed");
    assert.equal(getCheck(report, "git-tags").status, "failed");
    assert.equal(getCheck(report, "git-tags").localTagExists, true);
  });
});

test("remote release tag lookup failure is required by default", () => {
  withTempRepo((repoRoot) => {
    const report = runPreflight(repoRoot, {
      commandRunner: gitCommandRunner({ remoteTagError: true })
    });

    assert.equal(report.status, "failed");
    assert.equal(getCheck(report, "git-tags").status, "failed");
    assert.match(getCheck(report, "git-tags").stderr, /could not read from remote/);
  });
});

test("remote release tag lookup failure can be action-required for pre-tag dry runs", () => {
  withTempRepo((repoRoot) => {
    const report = runPreflight(repoRoot, {
      allowPrivate: true,
      commandRunner: gitCommandRunner({ remoteTagError: true })
    });

    assert.equal(report.status, "action_required");
    assert.equal(getCheck(report, "git-tags").status, "action_required");
    assert.match(getCheck(report, "git-tags").action, /confirm remote origin/);
  });
});

test("release candidate preflight fails when the remote release tag already exists", () => {
  withTempRepo((repoRoot) => {
    const report = runPreflight(repoRoot, {
      commandRunner: gitCommandRunner({ remoteTagExists: true })
    });

    assert.equal(report.status, "failed");
    assert.equal(getCheck(report, "git-tags").status, "failed");
    assert.equal(getCheck(report, "git-tags").remoteTagExists, true);
  });
});

test("release candidate preflight fails when public metadata is missing", () => {
  withTempRepo((repoRoot) => {
    fs.rmSync(path.join(repoRoot, "SECURITY.md"));

    const report = runPreflight(repoRoot);

    assert.equal(report.status, "failed");
    assert.equal(getCheck(report, "public-metadata").status, "failed");
    assert.deepEqual(getCheck(report, "public-metadata").missing, ["SECURITY.md"]);
  });
});

test("private GitHub visibility can be action-required for pre-tag dry runs", () => {
  withTempRepo((repoRoot) => {
    const report = runPreflight(repoRoot, {
      allowPrivate: true,
      visibility: "private"
    });

    assert.equal(report.status, "action_required");
    assert.equal(getCheck(report, "github-visibility").status, "action_required");
    assert.match(getCheck(report, "github-visibility").action, /make repo public/);
  });
});

test("release candidate preflight fails when the boundary verifier fails", () => {
  withTempRepo((repoRoot) => {
    const report = runPreflight(repoRoot, {
      boundaryVerifier: failingBoundaryVerifier
    });

    assert.equal(report.status, "failed");
    assert.equal(getCheck(report, "release-boundary").status, "failed");
    assert.equal(getCheck(report, "release-boundary").boundaryReport.status, "failed");
  });
});
