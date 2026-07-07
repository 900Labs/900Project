#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import { readBooleanOption, readOption } from "./cli-options.js";
import { verifyReleaseBoundaryRegressions } from "./release-boundary-regressions.js";

export const DEFAULT_RELEASE_TAG = "v0.1.0";
export const REQUIRED_PUBLIC_METADATA_FILES = Object.freeze([
  "LICENSE",
  "NOTICE",
  "CODE_OF_CONDUCT.md",
  "GOVERNANCE.md",
  "SECURITY.md",
  "SUPPORT.md",
  "README.md",
  ".github/ISSUE_TEMPLATE/bug_report.md",
  ".github/ISSUE_TEMPLATE/feature_request.md",
  ".github/pull_request_template.md"
]);
export const REQUIRED_RELEASE_WORKFLOW_INPUTS = Object.freeze([
  "release_tag",
  "publish_release",
  "sign_updater",
  "notarize_macos"
]);
export const REQUIRED_RELEASE_WORKFLOW_SCRIPT = "scripts/release/release-publish-assets.js";

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readText(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function stripTagPrefix(releaseTag) {
  return releaseTag.replace(/^v/, "");
}

export function collectWorkflowDispatchInputs(workflowText) {
  const inputs = [];
  const lines = workflowText.split(/\r?\n/);
  let inWorkflowDispatch = false;
  let workflowDispatchIndent = -1;
  let inInputs = false;
  let inputsIndent = -1;

  for (const line of lines) {
    const indent = line.match(/^ */)?.[0].length ?? 0;
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    if (inInputs && indent <= inputsIndent) {
      inInputs = false;
    }

    if (inWorkflowDispatch && indent <= workflowDispatchIndent) {
      inWorkflowDispatch = false;
      inInputs = false;
    }

    if (/^workflow_dispatch:\s*$/.test(trimmed)) {
      inWorkflowDispatch = true;
      workflowDispatchIndent = indent;
      inInputs = false;
      continue;
    }

    if (!inWorkflowDispatch) {
      continue;
    }

    if (/^inputs:\s*$/.test(trimmed)) {
      inInputs = true;
      inputsIndent = indent;
      continue;
    }

    if (inInputs && indent === inputsIndent + 2) {
      const inputMatch = /^([A-Za-z0-9_-]+):\s*(?:#.*)?$/.exec(trimmed);
      if (inputMatch) {
        inputs.push(inputMatch[1]);
      }
    }
  }

  return inputs;
}

function parseCargoPackageVersion(cargoManifestText) {
  const packageBlock = cargoManifestText.split(/\n\[/)[0];
  const match = /^version\s*=\s*"([^"]+)"\s*$/m.exec(packageBlock);
  if (!match) {
    throw new Error("src-tauri/Cargo.toml is missing [package] version");
  }
  return match[1];
}

function runCommand(command, args, { cwd, commandRunner }) {
  if (commandRunner) {
    return commandRunner(command, args, { cwd });
  }

  try {
    const stdout = execFileSync(command, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    return { status: 0, stdout, stderr: "" };
  } catch (error) {
    return {
      status: typeof error.status === "number" ? error.status : 127,
      stdout: error.stdout?.toString?.() ?? "",
      stderr: error.stderr?.toString?.() ?? error.message
    };
  }
}

function okCheck(id, summary, details = {}) {
  return { id, status: "ok", summary, ...details };
}

function failedCheck(id, summary, details = {}) {
  return { id, status: "failed", summary, ...details };
}

function actionRequiredCheck(id, summary, details = {}) {
  return { id, status: "action_required", summary, ...details };
}

export function verifyReleaseVersions({
  repoRoot = process.cwd(),
  releaseTag = DEFAULT_RELEASE_TAG
} = {}) {
  const expectedVersion = stripTagPrefix(releaseTag);
  const packageManifest = readJson(path.join(repoRoot, "package.json"));
  const tauriConfig = readJson(path.join(repoRoot, "src-tauri", "tauri.conf.json"));
  const cargoManifestText = readText(path.join(repoRoot, "src-tauri", "Cargo.toml"));
  const versions = {
    "package.json": packageManifest.version,
    "src-tauri/tauri.conf.json": tauriConfig.version,
    "src-tauri/Cargo.toml": parseCargoPackageVersion(cargoManifestText)
  };
  const mismatches = Object.entries(versions).filter(
    ([, version]) => version !== expectedVersion
  );

  if (mismatches.length > 0) {
    return failedCheck(
      "release-versions",
      `Release versions must all equal ${expectedVersion} for ${releaseTag}`,
      { releaseTag, expectedVersion, versions }
    );
  }

  return okCheck("release-versions", `Release versions match ${releaseTag}`, {
    releaseTag,
    expectedVersion,
    versions
  });
}

export function verifyPublicMetadataFiles({ repoRoot = process.cwd() } = {}) {
  const files = REQUIRED_PUBLIC_METADATA_FILES.map((relativePath) => ({
    path: relativePath,
    exists: fs.existsSync(path.join(repoRoot, relativePath))
  }));
  const missing = files.filter((file) => !file.exists).map((file) => file.path);

  if (missing.length > 0) {
    return failedCheck("public-metadata", "Required public metadata files are missing", {
      requiredFiles: files.map((file) => file.path),
      missing
    });
  }

  return okCheck("public-metadata", "Required public metadata files are present", {
    requiredFiles: files.map((file) => file.path)
  });
}

export function verifyReleaseWorkflow({ repoRoot = process.cwd() } = {}) {
  const workflowPath = ".github/workflows/release.yml";
  const workflowText = readText(path.join(repoRoot, workflowPath));
  const workflowDispatchInputs = collectWorkflowDispatchInputs(workflowText);
  const missingInputs = REQUIRED_RELEASE_WORKFLOW_INPUTS.filter(
    (input) => !workflowDispatchInputs.includes(input)
  );
  const hasPublishScript = workflowText.includes(REQUIRED_RELEASE_WORKFLOW_SCRIPT);

  if (missingInputs.length > 0 || !hasPublishScript) {
    return failedCheck("release-workflow", "Release workflow is missing required RC inputs or publish script", {
      workflowPath,
      requiredInputs: [...REQUIRED_RELEASE_WORKFLOW_INPUTS],
      workflowDispatchInputs,
      missingInputs,
      requiredScript: REQUIRED_RELEASE_WORKFLOW_SCRIPT,
      hasRequiredScript: hasPublishScript
    });
  }

  return okCheck("release-workflow", "Release workflow exposes required RC inputs and publish script", {
    workflowPath,
    requiredInputs: [...REQUIRED_RELEASE_WORKFLOW_INPUTS],
    workflowDispatchInputs,
    requiredScript: REQUIRED_RELEASE_WORKFLOW_SCRIPT
  });
}

export function verifyGitTags({
  repoRoot = process.cwd(),
  releaseTag = DEFAULT_RELEASE_TAG,
  checkRemoteTags = true,
  allowRemoteTagActionRequired = false,
  commandRunner
} = {}) {
  const gitVersion = runCommand("git", ["--version"], { cwd: repoRoot, commandRunner });
  if (gitVersion.status !== 0) {
    return failedCheck("git-tags", "git is unavailable; release tag checks could not run", {
      releaseTag,
      checkRemoteTags,
      reason: gitVersion.stderr || gitVersion.stdout || "git command failed"
    });
  }

  const localTag = runCommand(
    "git",
    ["rev-parse", "--verify", "--quiet", `refs/tags/${releaseTag}`],
    { cwd: repoRoot, commandRunner }
  );
  if (localTag.status === 0) {
    return failedCheck("git-tags", `Local git tag ${releaseTag} already exists`, {
      releaseTag,
      localTagExists: true,
      remoteTagExists: null,
      checkRemoteTags
    });
  }

  if (!checkRemoteTags) {
    return okCheck("git-tags", `Local git tag ${releaseTag} is absent; remote tag check disabled`, {
      releaseTag,
      localTagExists: false,
      remoteTagExists: null,
      checkRemoteTags
    });
  }

  const remoteTag = runCommand(
    "git",
    ["ls-remote", "--tags", "origin", `refs/tags/${releaseTag}`],
    { cwd: repoRoot, commandRunner }
  );
  if (remoteTag.status !== 0) {
    const details = {
      releaseTag,
      localTagExists: false,
      remoteTagExists: null,
      checkRemoteTags,
      action: `confirm remote origin does not already have ${releaseTag} before creating or pushing the release tag`,
      stderr: remoteTag.stderr.trim()
    };
    if (allowRemoteTagActionRequired) {
      return actionRequiredCheck(
        "git-tags",
        `Remote tag ${releaseTag} could not be verified from this environment`,
        details
      );
    }
    return failedCheck("git-tags", `Could not verify remote tag ${releaseTag}`, details);
  }

  const remoteTagExists = remoteTag.stdout.trim().length > 0;
  if (remoteTagExists) {
    return failedCheck("git-tags", `Remote git tag ${releaseTag} already exists`, {
      releaseTag,
      localTagExists: false,
      remoteTagExists,
      checkRemoteTags
    });
  }

  return okCheck("git-tags", `Local and remote git tag ${releaseTag} are absent`, {
    releaseTag,
    localTagExists: false,
    remoteTagExists,
    checkRemoteTags
  });
}

export function verifyGitHubVisibility({
  repoRoot = process.cwd(),
  allowPrivate = false,
  visibility = process.env.GITHUB_REPOSITORY_VISIBILITY,
  commandRunner
} = {}) {
  let resolvedVisibility = visibility?.toLowerCase?.();
  let source = visibility ? "injected" : "unknown";

  if (!resolvedVisibility) {
    const ghVisibility = runCommand(
      "gh",
      ["repo", "view", "--json", "visibility", "--jq", ".visibility"],
      { cwd: repoRoot, commandRunner }
    );
    if (ghVisibility.status === 0 && ghVisibility.stdout.trim()) {
      resolvedVisibility = ghVisibility.stdout.trim().toLowerCase();
      source = "gh";
    }
  }

  if (resolvedVisibility === "public") {
    return okCheck("github-visibility", "GitHub repository visibility is public", {
      visibility: "public",
      source
    });
  }

  if (resolvedVisibility === "private") {
    const details = {
      visibility: "private",
      source,
      action: "make repo public before creating or pushing the release tag"
    };
    if (allowPrivate) {
      return actionRequiredCheck(
        "github-visibility",
        "GitHub repository is private; maintainer must make it public before tagging or release",
        details
      );
    }
    return failedCheck(
      "github-visibility",
      "GitHub repository must be public before tagging or release",
      details
    );
  }

  const unknownDetails = {
    visibility: resolvedVisibility ?? "unknown",
    source,
    action: "confirm repo is public before creating or pushing the release tag"
  };
  if (allowPrivate) {
    return actionRequiredCheck(
      "github-visibility",
      "GitHub repository visibility was not confirmed",
      unknownDetails
    );
  }

  return failedCheck(
    "github-visibility",
    "GitHub repository visibility must be confirmed public before tagging or release",
    unknownDetails
  );
}

export function runBoundaryVerifier({
  repoRoot = process.cwd(),
  boundaryVerifier = verifyReleaseBoundaryRegressions
} = {}) {
  const boundaryReport = boundaryVerifier({ repoRoot });
  if (boundaryReport.status !== "ok") {
    return failedCheck("release-boundary", "Release boundary verifier failed", {
      boundaryReport
    });
  }

  return okCheck("release-boundary", "Release boundary verifier passed", {
    boundaryReport
  });
}

export function buildReleaseCandidatePreflightReport({
  repoRoot = process.cwd(),
  releaseTag = DEFAULT_RELEASE_TAG,
  checkRemoteTags = true,
  allowPrivate = false,
  visibility,
  commandRunner,
  boundaryVerifier
} = {}) {
  const checks = [
    verifyReleaseVersions({ repoRoot, releaseTag }),
    verifyGitTags({
      repoRoot,
      releaseTag,
      checkRemoteTags,
      allowRemoteTagActionRequired: allowPrivate,
      commandRunner
    }),
    verifyPublicMetadataFiles({ repoRoot }),
    verifyReleaseWorkflow({ repoRoot }),
    runBoundaryVerifier({ repoRoot, boundaryVerifier }),
    verifyGitHubVisibility({ repoRoot, allowPrivate, visibility, commandRunner })
  ];
  const failedChecks = checks.filter((check) => check.status === "failed");
  const actionRequiredChecks = checks.filter((check) => check.status === "action_required");
  const status =
    failedChecks.length > 0 ? "failed" : actionRequiredChecks.length > 0 ? "action_required" : "ok";

  return {
    status,
    releaseTag,
    checks,
    summary: {
      ok: checks.filter((check) => check.status === "ok").length,
      failed: failedChecks.length,
      action_required: actionRequiredChecks.length,
      skipped: checks.filter((check) => check.status === "skipped").length
    }
  };
}

export function readCliOptions(argv = process.argv) {
  return {
    releaseTag: readOption("release-tag", DEFAULT_RELEASE_TAG, argv),
    checkRemoteTags: readBooleanOption("check-remote-tags", true, argv),
    allowPrivate: readBooleanOption("allow-private", false, argv),
    visibility: readOption("repo-visibility", undefined, argv)
  };
}

export function runCli(argv = process.argv) {
  const options = readCliOptions(argv);
  const report = buildReleaseCandidatePreflightReport({
    repoRoot: process.cwd(),
    ...options
  });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  return report.status === "failed" ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runCli(process.argv);
}
