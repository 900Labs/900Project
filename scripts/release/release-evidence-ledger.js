#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { readBooleanOption, readOption } from "./cli-options.js";
import { readReleaseScope } from "./release-scope.js";
import {
  listFilesRecursive,
  loadReleaseManifestsWithPaths,
  sha256File
} from "./release-artifacts.js";
import { verifyPublishedRelease } from "./release-verification.js";

function toPortablePath(value) {
  return value.split(path.sep).join("/");
}

function resolveWorkspacePath(workspaceRoot, targetPath) {
  if (path.isAbsolute(targetPath)) {
    return targetPath;
  }

  return path.resolve(workspaceRoot, targetPath);
}

function toWorkspaceRelativePath(workspaceRoot, absolutePath) {
  return toPortablePath(path.relative(workspaceRoot, absolutePath));
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function stagedManifestCandidatePaths(downloadsRoot, variant, releaseTag) {
  return [
    path.join(downloadsRoot, variant, "release-manifest.json"),
    path.join(downloadsRoot, `900project-${variant}-${releaseTag}`, "release-manifest.json")
  ];
}

export function resolveStagedManifestLocation({
  downloadsRoot,
  releaseTag,
  variant,
  discoveredLocations = new Map()
}) {
  if (!downloadsRoot) {
    throw new Error("downloadsRoot is required");
  }

  if (!variant) {
    throw new Error("variant is required");
  }

  const candidatePaths = stagedManifestCandidatePaths(downloadsRoot, variant, releaseTag ?? "");
  for (const candidatePath of candidatePaths) {
    if (fs.existsSync(candidatePath)) {
      return candidatePath;
    }
  }

  const discovered = discoveredLocations.get(variant);
  if (discovered) {
    return discovered.manifestPath;
  }

  throw new Error(
    `Unable to locate release-manifest.json for variant ${variant}; searched ${[
      ...candidatePaths,
      path.join(downloadsRoot ?? "", "**", "release-manifest.json")
    ]
      .map(toPortablePath)
      .join(", ")}`
  );
}

function buildDiscoveredManifestLocations(downloadsRoot) {
  const discoveredLocations = new Map();
  for (const location of loadReleaseManifestsWithPaths(downloadsRoot)) {
    const variant = location.manifest?.variant;
    if (typeof variant !== "string" || variant.length === 0) {
      throw new Error(
        `Staged release manifest is missing a variant: ${toPortablePath(location.manifestPath)}`
      );
    }

    const existing = discoveredLocations.get(variant);
    if (existing) {
      throw new Error(
        `Staged release manifests for variant ${variant} were found in multiple locations: ${[
          existing.manifestPath,
          location.manifestPath
        ]
          .map(toPortablePath)
          .join(", ")}`
      );
    }

    discoveredLocations.set(variant, location);
  }

  return discoveredLocations;
}

function filePointer(workspaceRoot, absolutePath, kind, extra = {}) {
  const stats = fs.statSync(absolutePath);
  return {
    kind,
    workspace_relative_path: toWorkspaceRelativePath(workspaceRoot, absolutePath),
    size_bytes: stats.size,
    sha256: sha256File(absolutePath),
    ...extra
  };
}

function ledgerCommand(command, outputs, notes = "") {
  return {
    command,
    outputs,
    ...(notes ? { notes } : {})
  };
}

function buildPublicationSteps({ signUpdater, releaseScope }) {
  const scopeOption = `--release-scope ${releaseScope}`;
  return [
    {
      id: "stage-release-artifacts",
      description: "Stage each variant into release-downloads together with its release-manifest.json.",
      commands: [
        ledgerCommand(
          "node scripts/release/stage-release-artifacts.js --release-tag <tag> --variant <variant> --bundle-root <bundle-root> --output-dir release-downloads/<variant> --sign-updater <true|false>",
          [
            "release-downloads/<variant>/release-manifest.json",
            "release-downloads/<variant>/<staged artifact files>"
          ]
        )
      ]
    },
    {
      id: "prepare-release-publish-directory",
      description:
        "Collect the staged artifacts into release-publish/, rebuild latest.json when updater signing is enabled, and verify the flattened publish directory.",
      commands: [
        ledgerCommand(
          `npm run release:publish:assets -- --downloads-root release-downloads --asset-directory release-publish --release-tag <tag> --repo <owner/repo> --sign-updater <true|false> ${scopeOption}`,
          signUpdater
            ? [
                "release-publish/release-index.json",
                "release-publish/latest.json",
                "release-publish/<verified asset files>"
              ]
            : [
                "release-publish/release-index.json",
                "release-publish/<verified asset files>"
              ]
        )
      ]
    },
    {
      id: "write-release-evidence-ledger",
      description:
        "Write a machine-readable ledger that points back to the exact staged manifests, publish assets, recovery docs, and supporting transfer-fixture evidence.",
      commands: [
        ledgerCommand(
          `npm run release:ledger -- --downloads-root release-downloads --asset-directory release-publish --release-tag <tag> --repo <owner/repo> --sign-updater <true|false> ${scopeOption}`,
          ["release-publish/release-evidence-ledger.json"]
        )
      ]
    },
    {
      id: "upload-release-assets",
      description:
        "Upload the already-verified release-publish/ files, including the release evidence ledger, to the draft GitHub release.",
      commands: [
        ledgerCommand(
          `npm run release:publish:assets -- --downloads-root release-downloads --asset-directory release-publish --release-tag <tag> --repo <owner/repo> --target-sha <reviewed-commit-sha> --sign-updater <true|false> ${scopeOption} --publish true --skip-collect true --skip-updater-manifest true`,
          ["draft GitHub release assets"],
          "Use --skip-updater-manifest false only when the rollback path intentionally rebuilds latest.json."
        )
      ]
    }
  ];
}

function deriveWorkflowContext({ workflowRunUrl, workflowRunId, workflowName, repo, env = process.env }) {
  const runId = workflowRunId || env.GITHUB_RUN_ID || null;
  const explicitUrl = workflowRunUrl || env.WORKFLOW_RUN_URL || null;
  const derivedUrl =
    explicitUrl ||
    (runId && repo && env.GITHUB_SERVER_URL
      ? `${env.GITHUB_SERVER_URL}/${repo}/actions/runs/${runId}`
      : null);

  return {
    workflow_name: workflowName || env.GITHUB_WORKFLOW || "Release",
    workflow_run_id: runId,
    workflow_run_url: derivedUrl,
    workflow_sha: /^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? "") ? env.GITHUB_SHA : null
  };
}

function describeTransferFixtureEvidence({
  workspaceRoot,
  transferFixtureCatalogPath,
  transferFixtureProcessDocPath
}) {
  const processDocPath = resolveWorkspacePath(workspaceRoot, transferFixtureProcessDocPath);
  const processDoc = filePointer(workspaceRoot, processDocPath, "repo-doc", {
    label: "Transfer fixture process"
  });
  const catalogPath = resolveWorkspacePath(workspaceRoot, transferFixtureCatalogPath);

  if (!fs.existsSync(catalogPath)) {
    return {
      available: false,
      expected_workspace_relative_path: toWorkspaceRelativePath(workspaceRoot, catalogPath),
      regenerate_commands: [
        "pnpm run fixtures:transfer:refresh",
        "pnpm run fixtures:transfer:smoke"
      ],
      process_doc: processDoc
    };
  }

  const payload = readJson(catalogPath);
  const scenarios = Array.isArray(payload.scenarios) ? payload.scenarios : [];

  return {
    available: true,
    catalog: filePointer(workspaceRoot, catalogPath, "supporting-evidence", {
      label: "Transfer fixture catalog"
    }),
    scenario_count: scenarios.length,
    scenario_ids: scenarios.map((scenario) => scenario.id).filter(Boolean).sort(),
    process_doc: processDoc
  };
}

export function buildReleaseEvidenceLedger({
  downloadsRoot,
  assetDirectory,
  logicalAssetDirectory = assetDirectory,
  releaseTag,
  releaseScope = "all",
  repo,
  signUpdater = false,
  notes = "",
  generatedAt = new Date().toISOString(),
  workspaceRoot = process.cwd(),
  workflowRunUrl = "",
  workflowRunId = "",
  workflowName = "",
  transferFixtureCatalogPath = "artifacts/transfer-fixtures/catalog.json",
  transferFixtureProcessDocPath = "docs/process/transfer-fixtures.md",
  releaseProcessDocPath = "docs/process/release.md",
  rollbackDrillDocPath = "docs/process/release-rollback-drill.md"
}) {
  if (!downloadsRoot) {
    throw new Error("downloadsRoot is required");
  }

  if (!assetDirectory) {
    throw new Error("assetDirectory is required");
  }

  if (!releaseTag) {
    throw new Error("releaseTag is required");
  }

  const verification = verifyPublishedRelease({
    downloadsRoot,
    assetDirectory,
    releaseTag,
    releaseScope,
    repo,
    signUpdater,
    notes
  });
  const discoveredLocations = buildDiscoveredManifestLocations(downloadsRoot);
  const manifests = [...discoveredLocations.values()].map((location) => location.manifest);
  const releaseProcessDoc = filePointer(
    workspaceRoot,
    resolveWorkspacePath(workspaceRoot, releaseProcessDocPath),
    "repo-doc",
    { label: "Release process" }
  );
  const rollbackDrillDoc = filePointer(
    workspaceRoot,
    resolveWorkspacePath(workspaceRoot, rollbackDrillDocPath),
    "repo-doc",
    { label: "Release rollback drill" }
  );
  const releaseIndex = filePointer(
    workspaceRoot,
    path.join(assetDirectory, "release-index.json"),
    "publish-asset",
    {
      label: "Published release index",
      workspace_relative_path: toWorkspaceRelativePath(
        workspaceRoot,
        path.join(logicalAssetDirectory, "release-index.json")
      )
    }
  );
  const latestPath = path.join(assetDirectory, "latest.json");
  const latestJson =
    signUpdater && fs.existsSync(latestPath)
      ? filePointer(workspaceRoot, latestPath, "publish-asset", {
          label: "Published updater manifest",
          workspace_relative_path: toWorkspaceRelativePath(
            workspaceRoot,
            path.join(logicalAssetDirectory, "latest.json")
          )
        })
      : null;

  const variantEvidence = manifests.map((manifest) => {
    const manifestPath = resolveStagedManifestLocation({
      downloadsRoot,
      releaseTag,
      variant: manifest.variant,
      discoveredLocations
    });
    const stagedRoot = path.dirname(manifestPath);
    return {
      variant: manifest.variant,
      platform: manifest.platform,
      windows_flavor: manifest.windows_flavor,
      include_updater_artifacts: Boolean(manifest.include_updater_artifacts),
      manifest: filePointer(workspaceRoot, manifestPath, "staged-manifest", {
        label: `${manifest.variant} release manifest`
      }),
      artifacts: manifest.artifacts.map((artifact) => ({
        staged_file_name: artifact.staged_file_name,
        source_relative_path: artifact.source_relative_path,
        kind: artifact.kind,
        updater_target: artifact.updater_target,
        size_bytes: artifact.size_bytes,
        sha256: artifact.sha256,
        produced_by_step: "stage-release-artifacts",
        published_by_step: "upload-release-assets",
        staged_pointer: {
          workspace_relative_path: toWorkspaceRelativePath(
            workspaceRoot,
            path.join(stagedRoot, artifact.staged_file_name)
          )
        },
        publish_pointer: {
          workspace_relative_path: toWorkspaceRelativePath(
            workspaceRoot,
            path.join(logicalAssetDirectory, artifact.staged_file_name)
          )
        }
      }))
    };
  });

  const publishAssets = listFilesRecursive(assetDirectory)
    .filter((absolutePath) => path.basename(absolutePath) !== "release-evidence-ledger.json")
    .map((absolutePath) =>
      filePointer(workspaceRoot, absolutePath, "publish-asset", {
        workspace_relative_path: toWorkspaceRelativePath(
          workspaceRoot,
          path.join(logicalAssetDirectory, path.basename(absolutePath))
        )
      })
    )
    .sort((left, right) => left.workspace_relative_path.localeCompare(right.workspace_relative_path));

  return {
    schema_version: 1,
    generated_at: generatedAt,
    release_tag: releaseTag,
    release_scope: releaseScope,
    repo: repo || null,
    sign_updater: Boolean(signUpdater),
    notes: notes || "",
    workflow_context: deriveWorkflowContext({
      workflowRunUrl,
      workflowRunId,
      workflowName,
      repo
    }),
    verification_summary: verification,
    publication_steps: buildPublicationSteps({ signUpdater, releaseScope }),
    release_process_doc: releaseProcessDoc,
    rollback_drill_doc: rollbackDrillDoc,
    transfer_fixture_evidence: describeTransferFixtureEvidence({
      workspaceRoot,
      transferFixtureCatalogPath,
      transferFixtureProcessDocPath
    }),
    variant_evidence: variantEvidence,
    publish_evidence: {
      release_index: releaseIndex,
      latest_json: latestJson,
      upload_candidates: publishAssets
    },
    rollback_scenarios: [
      {
        id: "one-bad-staged-artifact",
        doc_anchor: "one-bad-staged-artifact",
        required_steps: [
          "stage-release-artifacts",
          "prepare-release-publish-directory",
          "write-release-evidence-ledger",
          "upload-release-assets"
        ]
      },
      {
        id: "one-failed-updater-manifest-or-note-change",
        doc_anchor: "one-failed-updater-manifest-or-note-change",
        required_steps: [
          "prepare-release-publish-directory",
          "write-release-evidence-ledger",
          "upload-release-assets"
        ]
      },
      {
        id: "interrupted-draft-release-publish",
        doc_anchor: "interrupted-draft-release-publish",
        required_steps: ["write-release-evidence-ledger", "upload-release-assets"]
      }
    ]
  };
}

export function writeReleaseEvidenceLedger({
  outputPath,
  ...options
}) {
  const targetPath = outputPath || path.join(options.assetDirectory, "release-evidence-ledger.json");
  const ledger = buildReleaseEvidenceLedger(options);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, `${JSON.stringify(ledger, null, 2)}\n`);

  return {
    ledger,
    outputPath: targetPath
  };
}

function runReleaseEvidenceLedgerCli({ argv = process.argv, env = process.env } = {}) {
  const downloadsRoot = readOption("downloads-root", env.DOWNLOADS_ROOT, argv);
  const assetDirectory = readOption("asset-directory", env.ASSET_DIRECTORY, argv);
  const outputPath = readOption("output-path", env.RELEASE_EVIDENCE_OUTPUT || "", argv);
  const releaseTag = readOption("release-tag", env.RELEASE_TAG, argv);
  const releaseScope = readReleaseScope(argv, env);
  const repo = readOption("repo", env.GITHUB_REPOSITORY || "", argv);
  const notes = readOption("notes", env.RELEASE_NOTES || "", argv);
  const signUpdater = readBooleanOption("sign-updater", env.SIGN_UPDATER ?? false, argv);
  const workflowRunUrl = readOption("workflow-run-url", env.WORKFLOW_RUN_URL || "", argv);
  const workflowRunId = readOption("workflow-run-id", env.GITHUB_RUN_ID || "", argv);
  const workflowName = readOption("workflow-name", env.GITHUB_WORKFLOW || "", argv);
  const transferFixtureCatalogPath = readOption(
    "transfer-fixture-catalog",
    env.TRANSFER_FIXTURE_CATALOG || "artifacts/transfer-fixtures/catalog.json",
    argv
  );

  const result = writeReleaseEvidenceLedger({
    downloadsRoot,
    assetDirectory,
    outputPath,
    releaseTag,
    releaseScope,
    repo,
    notes,
    signUpdater,
    workflowRunUrl,
    workflowRunId,
    workflowName,
    transferFixtureCatalogPath
  });

  console.log(
    `Wrote release evidence ledger for ${releaseTag} to ${result.outputPath}: ${result.ledger.verification_summary.variantCount} variants, ${result.ledger.verification_summary.artifactCount} artifacts.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runReleaseEvidenceLedgerCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
