#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { readOption } from "./cli-options.js";
import { listFilesRecursive, sha256File } from "./release-artifacts.js";
import { verifyReleaseBoundaryRegressions } from "./release-boundary-regressions.js";

export const RELEASE_WITNESS_FORMAT_VERSION = 1;
export const RELEASE_WITNESS_FILE_NAME = "release-witness.json";
export const BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH = path.join(
  "evidence",
  "release-boundary",
  "release-boundary-regressions.json"
);
export const GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH = path.join(
  "evidence",
  "github-release",
  "github-release-snapshot.json"
);

const MANAGED_OUTPUT_RELATIVE_PATHS = Object.freeze([
  RELEASE_WITNESS_FILE_NAME,
  path.join("evidence", "release-downloads"),
  path.join("evidence", "release-publish"),
  path.join("evidence", "release-boundary"),
  path.join("evidence", "github-release")
]);

function fail(message) {
  throw new Error(message);
}

function ensure(condition, message) {
  if (!condition) {
    fail(message);
  }
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toPortablePath(value) {
  return value.split(path.sep).join("/");
}

function pathIsWithinRoot(rootPath, targetPath) {
  const relative = path.relative(rootPath, targetPath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function toWorkspaceRelativePath(workspaceRoot, absolutePath) {
  return toPortablePath(path.relative(workspaceRoot, absolutePath));
}

function resolveWorkspaceOwnedPath(workspaceRoot, workspaceRelativePath) {
  if (typeof workspaceRelativePath !== "string" || workspaceRelativePath.trim().length === 0) {
    return {
      ok: false,
      reason: "Workspace-relative path is required."
    };
  }

  const absolutePath = path.resolve(workspaceRoot, workspaceRelativePath);
  if (!pathIsWithinRoot(workspaceRoot, absolutePath)) {
    return {
      ok: false,
      reason: `Refused to read ${workspaceRelativePath} because it escapes the configured workspace root.`
    };
  }

  return {
    ok: true,
    absolutePath,
    workspaceRelativePath: toWorkspaceRelativePath(workspaceRoot, absolutePath)
  };
}

function resolveWitnessPath(workspaceRoot, targetPath) {
  if (typeof targetPath !== "string" || targetPath.trim().length === 0) {
    fail("A witness path value is required.");
  }

  if (path.isAbsolute(targetPath)) {
    return path.resolve(targetPath);
  }

  return path.resolve(workspaceRoot, targetPath);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function tryReadJson(filePath) {
  try {
    return {
      ok: true,
      value: readJson(filePath)
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

function sha256Text(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function copyFileToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const absoluteOutputPath = path.join(outputDir, outputRelativePath);
  fs.mkdirSync(path.dirname(absoluteOutputPath), { recursive: true });
  fs.copyFileSync(sourcePath, absoluteOutputPath);

  const stats = fs.statSync(absoluteOutputPath);
  return {
    output_relative_path: toPortablePath(outputRelativePath),
    size_bytes: stats.size,
    sha256: sha256File(absoluteOutputPath)
  };
}

function resetManagedOutputPaths(outputDir) {
  for (const relativePath of MANAGED_OUTPUT_RELATIVE_PATHS) {
    fs.rmSync(path.join(outputDir, relativePath), {
      force: true,
      recursive: true
    });
  }
}

function buildMissingRecord({
  id,
  label,
  kind,
  derivation,
  workspaceRelativePath = null,
  missingReason,
  notes = []
}) {
  return {
    id,
    label,
    kind,
    derivation,
    workspace_relative_path: workspaceRelativePath,
    status: "missing",
    copied_output_relative_path: null,
    copied_size_bytes: null,
    copied_sha256: null,
    missing_reason: missingReason,
    notes
  };
}

function buildNotApplicableRecord({
  id,
  label,
  kind,
  derivation,
  workspaceRelativePath = null,
  notes = []
}) {
  return {
    id,
    label,
    kind,
    derivation,
    workspace_relative_path: workspaceRelativePath,
    status: "not_applicable",
    copied_output_relative_path: null,
    copied_size_bytes: null,
    copied_sha256: null,
    missing_reason: null,
    notes
  };
}

function copyWorkspaceEvidence({
  id,
  label,
  kind,
  workspaceRoot,
  outputDir,
  workspaceRelativePath,
  applicable = true,
  missingReason,
  notes = []
}) {
  if (!applicable) {
    return {
      record: buildNotApplicableRecord({
        id,
        label,
        kind,
        derivation: "local",
        workspaceRelativePath,
        notes
      }),
      sourceAbsolutePath: null
    };
  }

  const resolved = resolveWorkspaceOwnedPath(workspaceRoot, workspaceRelativePath);
  if (!resolved.ok) {
    return {
      record: buildMissingRecord({
        id,
        label,
        kind,
        derivation: "local",
        workspaceRelativePath,
        missingReason: resolved.reason,
        notes
      }),
      sourceAbsolutePath: null
    };
  }

  if (!fs.existsSync(resolved.absolutePath)) {
    return {
      record: buildMissingRecord({
        id,
        label,
        kind,
        derivation: "local",
        workspaceRelativePath: resolved.workspaceRelativePath,
        missingReason:
          missingReason ||
          `Expected repo-owned evidence is absent from the current checkout: ${resolved.workspaceRelativePath}.`,
        notes
      }),
      sourceAbsolutePath: null
    };
  }

  const copied = copyFileToOutput({
    sourcePath: resolved.absolutePath,
    outputDir,
    outputRelativePath: path.join("evidence", resolved.workspaceRelativePath)
  });

  return {
    record: {
      id,
      label,
      kind,
      derivation: "local",
      workspace_relative_path: resolved.workspaceRelativePath,
      status: "copied",
      copied_output_relative_path: copied.output_relative_path,
      copied_size_bytes: copied.size_bytes,
      copied_sha256: copied.sha256,
      missing_reason: null,
      notes
    },
    sourceAbsolutePath: resolved.absolutePath
  };
}

function normalizeArtifact(artifact) {
  return {
    staged_file_name:
      typeof artifact?.staged_file_name === "string" ? artifact.staged_file_name : null,
    source_relative_path:
      typeof artifact?.source_relative_path === "string" ? artifact.source_relative_path : null,
    kind: typeof artifact?.kind === "string" ? artifact.kind : null,
    subject_file_name:
      typeof artifact?.subject_file_name === "string" ? artifact.subject_file_name : null,
    subject_staged_file_name:
      typeof artifact?.subject_staged_file_name === "string"
        ? artifact.subject_staged_file_name
        : null,
    updater_target:
      typeof artifact?.updater_target === "string" ? artifact.updater_target : null,
    size_bytes: typeof artifact?.size_bytes === "number" ? artifact.size_bytes : null,
    sha256: typeof artifact?.sha256 === "string" ? artifact.sha256 : null
  };
}

function normalizeManifest(manifest) {
  return {
    release_tag: typeof manifest?.release_tag === "string" ? manifest.release_tag : null,
    variant: typeof manifest?.variant === "string" ? manifest.variant : null,
    platform: typeof manifest?.platform === "string" ? manifest.platform : null,
    windows_flavor:
      typeof manifest?.windows_flavor === "string" ? manifest.windows_flavor : null,
    include_updater_artifacts: Boolean(manifest?.include_updater_artifacts),
    artifacts: Array.isArray(manifest?.artifacts)
      ? manifest.artifacts
          .map((artifact) => normalizeArtifact(artifact))
          .filter((artifact) => artifact.staged_file_name)
          .sort((left, right) =>
            left.staged_file_name.localeCompare(right.staged_file_name)
          )
      : []
  };
}

function normalizeReleaseIndex(payload) {
  return {
    release_tag: typeof payload?.release_tag === "string" ? payload.release_tag : null,
    generated_at: typeof payload?.generated_at === "string" ? payload.generated_at : null,
    manifests: Array.isArray(payload?.manifests)
      ? payload.manifests
          .map((manifest) => normalizeManifest(manifest))
          .filter((manifest) => manifest.variant)
          .sort((left, right) => left.variant.localeCompare(right.variant))
      : []
  };
}

function normalizeDigest(value) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  return trimmed.replace(/^sha256:/i, "").toLowerCase();
}

function normalizeGitHubReleaseSnapshot(payload) {
  ensure(isRecord(payload), "GitHub release snapshot must be a JSON object.");
  ensure(Array.isArray(payload.assets), "GitHub release snapshot must include an assets array.");

  return {
    tag_name: typeof payload.tag_name === "string" ? payload.tag_name : null,
    name: typeof payload.name === "string" ? payload.name : null,
    draft: Boolean(payload.draft),
    prerelease: Boolean(payload.prerelease),
    html_url: typeof payload.html_url === "string" ? payload.html_url : null,
    created_at: typeof payload.created_at === "string" ? payload.created_at : null,
    published_at: typeof payload.published_at === "string" ? payload.published_at : null,
    assets: payload.assets
      .filter((asset) => isRecord(asset) && typeof asset.name === "string")
      .map((asset) => ({
        name: asset.name,
        size_bytes: typeof asset.size === "number" ? asset.size : null,
        sha256: normalizeDigest(asset.digest ?? asset.sha256),
        content_type: typeof asset.content_type === "string" ? asset.content_type : null,
        browser_download_url:
          typeof asset.browser_download_url === "string" ? asset.browser_download_url : null,
        download_count:
          typeof asset.download_count === "number" ? asset.download_count : null,
        created_at: typeof asset.created_at === "string" ? asset.created_at : null,
        updated_at: typeof asset.updated_at === "string" ? asset.updated_at : null
      }))
      .sort((left, right) => left.name.localeCompare(right.name))
  };
}

function normalizeWorkflowContext(workflowContext) {
  if (!isRecord(workflowContext)) {
    return {
      workflow_name: null,
      workflow_run_id: null,
      workflow_run_url: null
    };
  }

  return {
    workflow_name:
      typeof workflowContext.workflow_name === "string"
        ? workflowContext.workflow_name
        : null,
    workflow_run_id:
      typeof workflowContext.workflow_run_id === "string" ||
      typeof workflowContext.workflow_run_id === "number"
        ? String(workflowContext.workflow_run_id)
        : null,
    workflow_run_url:
      typeof workflowContext.workflow_run_url === "string"
        ? workflowContext.workflow_run_url
        : null
  };
}

function compareManifestSets({ stagedManifests, releaseIndexManifests }) {
  if (stagedManifests.length === 0) {
    return {
      status: "warning",
      staged_variant_count: 0,
      release_index_variant_count: releaseIndexManifests.length,
      missing_variants: [],
      unexpected_variants: releaseIndexManifests.map((manifest) => manifest.variant),
      variant_field_mismatches: [],
      missing_artifacts: [],
      unexpected_artifacts: [],
      artifact_field_mismatches: [],
      notes: ["No staged release manifests were available for comparison."]
    };
  }

  if (releaseIndexManifests.length === 0) {
    return {
      status: "warning",
      staged_variant_count: stagedManifests.length,
      release_index_variant_count: 0,
      missing_variants: stagedManifests.map((manifest) => manifest.variant),
      unexpected_variants: [],
      variant_field_mismatches: [],
      missing_artifacts: [],
      unexpected_artifacts: [],
      artifact_field_mismatches: [],
      notes: ["release-index.json did not contain any manifests to compare."]
    };
  }

  const stagedByVariant = new Map(stagedManifests.map((manifest) => [manifest.variant, manifest]));
  const releaseIndexByVariant = new Map(
    releaseIndexManifests.map((manifest) => [manifest.variant, manifest])
  );

  const missingVariants = [...stagedByVariant.keys()]
    .filter((variant) => !releaseIndexByVariant.has(variant))
    .sort();
  const unexpectedVariants = [...releaseIndexByVariant.keys()]
    .filter((variant) => !stagedByVariant.has(variant))
    .sort();
  const variantFieldMismatches = [];
  const missingArtifacts = [];
  const unexpectedArtifacts = [];
  const artifactFieldMismatches = [];

  for (const variant of [...stagedByVariant.keys()].sort()) {
    if (!releaseIndexByVariant.has(variant)) {
      continue;
    }

    const staged = stagedByVariant.get(variant);
    const releaseIndex = releaseIndexByVariant.get(variant);

    for (const field of [
      "release_tag",
      "platform",
      "windows_flavor",
      "include_updater_artifacts"
    ]) {
      if (staged[field] !== releaseIndex[field]) {
        variantFieldMismatches.push({
          variant,
          field,
          staged_value: staged[field],
          release_index_value: releaseIndex[field]
        });
      }
    }

    const stagedArtifacts = new Map(
      staged.artifacts.map((artifact) => [artifact.staged_file_name, artifact])
    );
    const releaseIndexArtifacts = new Map(
      releaseIndex.artifacts.map((artifact) => [artifact.staged_file_name, artifact])
    );

    for (const fileName of [...stagedArtifacts.keys()].sort()) {
      if (!releaseIndexArtifacts.has(fileName)) {
        missingArtifacts.push({ variant, staged_file_name: fileName });
        continue;
      }

      const stagedArtifact = stagedArtifacts.get(fileName);
      const releaseIndexArtifact = releaseIndexArtifacts.get(fileName);
      for (const field of [
        "source_relative_path",
        "kind",
        "subject_file_name",
        "subject_staged_file_name",
        "updater_target",
        "size_bytes",
        "sha256"
      ]) {
        if (stagedArtifact[field] !== releaseIndexArtifact[field]) {
          artifactFieldMismatches.push({
            variant,
            staged_file_name: fileName,
            field,
            staged_value: stagedArtifact[field],
            release_index_value: releaseIndexArtifact[field]
          });
        }
      }
    }

    for (const fileName of [...releaseIndexArtifacts.keys()].sort()) {
      if (!stagedArtifacts.has(fileName)) {
        unexpectedArtifacts.push({ variant, staged_file_name: fileName });
      }
    }
  }

  const status =
    missingVariants.length > 0 ||
    unexpectedVariants.length > 0 ||
    variantFieldMismatches.length > 0 ||
    missingArtifacts.length > 0 ||
    unexpectedArtifacts.length > 0 ||
    artifactFieldMismatches.length > 0
      ? "warning"
      : "ok";

  return {
    status,
    staged_variant_count: stagedManifests.length,
    release_index_variant_count: releaseIndexManifests.length,
    missing_variants: missingVariants,
    unexpected_variants: unexpectedVariants,
    variant_field_mismatches: variantFieldMismatches,
    missing_artifacts: missingArtifacts,
    unexpected_artifacts: unexpectedArtifacts,
    artifact_field_mismatches: artifactFieldMismatches,
    notes: []
  };
}

function buildPublishInventory({ workspaceRoot, publishRoot }) {
  if (!publishRoot || !fs.existsSync(publishRoot)) {
    return [];
  }

  return listFilesRecursive(publishRoot).map((absolutePath) => {
    const publishRelativePath = toPortablePath(path.relative(publishRoot, absolutePath));
    const stats = fs.statSync(absolutePath);
    return {
      file_name: publishRelativePath,
      workspace_relative_path: toWorkspaceRelativePath(workspaceRoot, absolutePath),
      size_bytes: stats.size,
      sha256: sha256File(absolutePath)
    };
  });
}

function comparePublishInventory({
  manifestSourceManifests,
  manifestSource,
  publishInventory,
  signUpdater
}) {
  if (manifestSourceManifests.length === 0) {
    return {
      status: "warning",
      manifest_source: manifestSource,
      expected_file_count: signUpdater ? 3 : 2,
      actual_file_count: publishInventory.length,
      missing_expected_files: [],
      unexpected_publish_files: publishInventory.map((entry) => entry.file_name),
      size_mismatches: [],
      sha256_mismatches: [],
      notes: ["No manifest inventory was available for publish-directory comparison."]
    };
  }

  const artifactExpectations = new Map();
  for (const manifest of manifestSourceManifests) {
    for (const artifact of manifest.artifacts) {
      artifactExpectations.set(artifact.staged_file_name, artifact);
    }
  }

  const expectedFiles = new Set([...artifactExpectations.keys(), "release-index.json", "release-evidence-ledger.json"]);
  if (signUpdater) {
    expectedFiles.add("latest.json");
  }

  const actualByFileName = new Map(publishInventory.map((entry) => [entry.file_name, entry]));
  const missingExpectedFiles = [...expectedFiles]
    .filter((fileName) => !actualByFileName.has(fileName))
    .sort();
  const unexpectedPublishFiles = publishInventory
    .filter((entry) => !expectedFiles.has(entry.file_name))
    .map((entry) => entry.file_name)
    .sort();
  const sizeMismatches = [];
  const sha256Mismatches = [];

  for (const [fileName, expected] of artifactExpectations.entries()) {
    const actual = actualByFileName.get(fileName);
    if (!actual) {
      continue;
    }

    if (expected.size_bytes !== null && actual.size_bytes !== expected.size_bytes) {
      sizeMismatches.push({
        file_name: fileName,
        expected_size_bytes: expected.size_bytes,
        actual_size_bytes: actual.size_bytes
      });
    }

    if (expected.sha256 && actual.sha256 !== expected.sha256) {
      sha256Mismatches.push({
        file_name: fileName,
        expected_sha256: expected.sha256,
        actual_sha256: actual.sha256
      });
    }
  }

  const status =
    missingExpectedFiles.length > 0 ||
    unexpectedPublishFiles.length > 0 ||
    sizeMismatches.length > 0 ||
    sha256Mismatches.length > 0
      ? "warning"
      : "ok";

  return {
    status,
    manifest_source: manifestSource,
    expected_file_count: expectedFiles.size,
    actual_file_count: publishInventory.length,
    missing_expected_files: missingExpectedFiles,
    unexpected_publish_files: unexpectedPublishFiles,
    size_mismatches: sizeMismatches.sort((left, right) =>
      left.file_name.localeCompare(right.file_name)
    ),
    sha256_mismatches: sha256Mismatches.sort((left, right) =>
      left.file_name.localeCompare(right.file_name)
    ),
    notes: []
  };
}

function decodeAssetFileNameFromUrl(url) {
  if (typeof url !== "string" || url.length === 0) {
    return null;
  }

  try {
    return decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
  } catch {
    return null;
  }
}

function selectPreferredUpdaterSignature(artifacts) {
  const matchers = [
    (subjectFileName) => subjectFileName?.endsWith(".AppImage"),
    (subjectFileName) => subjectFileName?.endsWith(".app.tar.gz"),
    (subjectFileName) => subjectFileName?.endsWith(".exe"),
    (subjectFileName) => subjectFileName?.endsWith(".msi")
  ];

  for (const matcher of matchers) {
    const candidate = artifacts.find((artifact) =>
      matcher(artifact.subject_staged_file_name)
    );
    if (candidate) {
      return candidate;
    }
  }

  return artifacts[0] ?? null;
}

function buildUpdaterProvenance({
  manifests,
  latestPayload,
  latestStatus,
  publishRoot,
  releaseTag,
  repo,
  signUpdater,
  releaseNotes
}) {
  const normalizedManifests = manifests;
  const manifestArtifacts = normalizedManifests.flatMap((manifest) =>
    manifest.artifacts.map((artifact) => ({
      ...artifact,
      variant: manifest.variant
    }))
  );
  const artifactsByFileName = new Map(
    manifestArtifacts.map((artifact) => [artifact.staged_file_name, artifact])
  );
  const signatureArtifacts = manifestArtifacts
    .filter((artifact) => artifact.kind === "updater-signature")
    .sort((left, right) =>
      `${left.updater_target || ""}:${left.staged_file_name}`.localeCompare(
        `${right.updater_target || ""}:${right.staged_file_name}`
      )
    );
  const selectedSignatureArtifactsByTarget = new Map();
  for (const target of [
    ...new Set(signatureArtifacts.map((artifact) => artifact.updater_target).filter(Boolean))
  ].sort()) {
    const candidates = signatureArtifacts.filter((artifact) => artifact.updater_target === target);
    const selected = selectPreferredUpdaterSignature(candidates);
    if (selected) {
      selectedSignatureArtifactsByTarget.set(target, selected);
    }
  }
  const latestPlatforms =
    isRecord(latestPayload?.platforms) && latestStatus === "copied" ? latestPayload.platforms : {};
  const platformTargets = Object.keys(latestPlatforms).sort();
  const signatureTargets = [...selectedSignatureArtifactsByTarget.keys()].sort();

  if (!signUpdater && signatureArtifacts.length === 0 && platformTargets.length === 0) {
    return {
      status: "not_applicable",
      version: null,
      expected_version: releaseTag.startsWith("v") ? releaseTag.slice(1) : releaseTag,
      notes_match_release_evidence: null,
      missing_targets_in_latest_json: [],
      unexpected_targets_in_latest_json: [],
      targets: [],
      notes: ["Updater signing was disabled for this release evidence set."]
    };
  }

  const missingTargetsInLatestJson = signatureTargets.filter(
    (target) => !platformTargets.includes(target)
  );
  const unexpectedTargetsInLatestJson = platformTargets.filter(
    (target) => !signatureTargets.includes(target)
  );
  const expectedVersion = releaseTag.startsWith("v") ? releaseTag.slice(1) : releaseTag;
  const expectedNotes = releaseNotes || "";

  const targets = [...new Set([...signatureTargets, ...platformTargets])]
    .sort()
    .map((target) => {
      const signatureArtifact = selectedSignatureArtifactsByTarget.get(target) || null;
      const subjectArtifact = signatureArtifact?.subject_staged_file_name
        ? artifactsByFileName.get(signatureArtifact.subject_staged_file_name) || null
        : null;
      const latestEntry = isRecord(latestPlatforms[target]) ? latestPlatforms[target] : null;
      const signatureFilePath =
        publishRoot && signatureArtifact?.staged_file_name
          ? path.join(publishRoot, signatureArtifact.staged_file_name)
          : null;
      const signatureFilePresent =
        Boolean(signatureFilePath) && fs.existsSync(signatureFilePath);
      const signatureFileContents = signatureFilePresent
        ? fs.readFileSync(signatureFilePath, "utf8").trim()
        : null;
      const expectedDownloadUrl =
        repo && signatureArtifact?.subject_staged_file_name
          ? `https://github.com/${repo}/releases/download/${releaseTag}/${encodeURIComponent(signatureArtifact.subject_staged_file_name)}`
          : null;
      const latestUrlFileName = decodeAssetFileNameFromUrl(latestEntry?.url ?? null);

      return {
        target,
        subject_staged_file_name: signatureArtifact?.subject_staged_file_name ?? null,
        subject_kind: subjectArtifact?.kind ?? null,
        subject_sha256: subjectArtifact?.sha256 ?? null,
        subject_size_bytes: subjectArtifact?.size_bytes ?? null,
        signature_staged_file_name: signatureArtifact?.staged_file_name ?? null,
        signature_sha256: signatureArtifact?.sha256 ?? null,
        signature_size_bytes: signatureArtifact?.size_bytes ?? null,
        latest_json_present: Boolean(latestEntry),
        latest_json_url: typeof latestEntry?.url === "string" ? latestEntry.url : null,
        latest_json_asset_file_name: latestUrlFileName,
        asset_file_name_matches_subject:
          latestUrlFileName && signatureArtifact?.subject_staged_file_name
            ? latestUrlFileName === signatureArtifact.subject_staged_file_name
            : null,
        url_matches_expected_download_url:
          expectedDownloadUrl && typeof latestEntry?.url === "string"
            ? latestEntry.url === expectedDownloadUrl
            : null,
        signature_file_present: signatureFilePresent,
        signature_matches_signature_file:
          signatureFileContents && typeof latestEntry?.signature === "string"
            ? latestEntry.signature === signatureFileContents
            : null
      };
    });

  const status =
    latestStatus !== "copied" ||
    latestPayload?.version !== expectedVersion ||
    ((latestPayload?.notes ?? "") !== expectedNotes) ||
    missingTargetsInLatestJson.length > 0 ||
    unexpectedTargetsInLatestJson.length > 0 ||
    targets.some(
      (target) =>
        target.latest_json_present === false ||
        target.signature_file_present === false ||
        target.asset_file_name_matches_subject === false ||
        target.signature_matches_signature_file === false ||
        target.url_matches_expected_download_url === false
    )
      ? "warning"
      : "ok";

  return {
    status,
    version: typeof latestPayload?.version === "string" ? latestPayload.version : null,
    expected_version: expectedVersion,
    notes_present_in_latest_json: Boolean(latestPayload?.notes),
    notes_match_release_evidence: (latestPayload?.notes ?? "") === expectedNotes,
    latest_pub_date:
      typeof latestPayload?.pub_date === "string" ? latestPayload.pub_date : null,
    missing_targets_in_latest_json: missingTargetsInLatestJson,
    unexpected_targets_in_latest_json: unexpectedTargetsInLatestJson,
    targets,
    notes: []
  };
}

function compareGitHubReleaseSnapshot({ snapshot, publishInventory, releaseTag }) {
  const localByFileName = new Map(publishInventory.map((entry) => [entry.file_name, entry]));
  const snapshotByName = new Map(snapshot.assets.map((asset) => [asset.name, asset]));

  const missingInSnapshot = publishInventory
    .filter((entry) => !snapshotByName.has(entry.file_name))
    .map((entry) => entry.file_name)
    .sort();
  const unexpectedSnapshotAssets = snapshot.assets
    .filter((asset) => !localByFileName.has(asset.name))
    .map((asset) => asset.name)
    .sort();
  const sizeMismatches = [];
  const sha256Mismatches = [];
  const assetsWithoutSnapshotDigest = [];

  for (const [fileName, localAsset] of localByFileName.entries()) {
    const externalAsset = snapshotByName.get(fileName);
    if (!externalAsset) {
      continue;
    }

    if (
      typeof externalAsset.size_bytes === "number" &&
      externalAsset.size_bytes !== localAsset.size_bytes
    ) {
      sizeMismatches.push({
        file_name: fileName,
        local_size_bytes: localAsset.size_bytes,
        github_release_size_bytes: externalAsset.size_bytes
      });
    }

    if (externalAsset.sha256) {
      if (externalAsset.sha256 !== localAsset.sha256) {
        sha256Mismatches.push({
          file_name: fileName,
          local_sha256: localAsset.sha256,
          github_release_sha256: externalAsset.sha256
        });
      }
    } else {
      assetsWithoutSnapshotDigest.push(fileName);
    }
  }

  const tagMatches =
    typeof snapshot.tag_name === "string" ? snapshot.tag_name === releaseTag : null;
  const status =
    missingInSnapshot.length > 0 ||
    unexpectedSnapshotAssets.length > 0 ||
    sizeMismatches.length > 0 ||
    sha256Mismatches.length > 0 ||
    tagMatches === false
      ? "warning"
      : "ok";

  return {
    status,
    tag_name_matches_release_tag: tagMatches,
    asset_count: snapshot.assets.length,
    missing_in_github_release: missingInSnapshot,
    unexpected_github_release_assets: unexpectedSnapshotAssets,
    size_mismatches: sizeMismatches.sort((left, right) =>
      left.file_name.localeCompare(right.file_name)
    ),
    sha256_mismatches: sha256Mismatches.sort((left, right) =>
      left.file_name.localeCompare(right.file_name)
    ),
    assets_without_snapshot_digest: assetsWithoutSnapshotDigest.sort()
  };
}

function validateLedger(ledger) {
  ensure(isRecord(ledger), "Release evidence ledger must be a JSON object.");
  ensure(
    ledger.schema_version === 1,
    `Unsupported release evidence ledger schema version: ${ledger.schema_version ?? "unknown"}`
  );
  ensure(
    typeof ledger.release_tag === "string" && ledger.release_tag.length > 0,
    "Release evidence ledger must include a release_tag."
  );
  ensure(
    Array.isArray(ledger.variant_evidence),
    "Release evidence ledger must include variant_evidence."
  );
  ensure(
    isRecord(ledger.publish_evidence),
    "Release evidence ledger must include publish_evidence."
  );
}

function buildStagedManifestDescriptors(ledger) {
  return [...ledger.variant_evidence]
    .sort((left, right) => String(left.variant).localeCompare(String(right.variant)))
    .map((variantEvidence) => ({
      id: `staged_manifest_${String(variantEvidence.variant).replace(/-/g, "_")}`,
      label: `${variantEvidence.variant} staged release manifest`,
      kind: "staged-manifest",
      workspaceRelativePath: variantEvidence?.manifest?.workspace_relative_path ?? null,
      notes: []
    }));
}

function derivePublishRoot(workspaceRoot, ledger, ledgerSourcePath) {
  const releaseIndexPath = ledger?.publish_evidence?.release_index?.workspace_relative_path;
  const resolvedReleaseIndex = resolveWorkspaceOwnedPath(workspaceRoot, releaseIndexPath);
  if (resolvedReleaseIndex.ok) {
    return {
      publishRoot: path.dirname(resolvedReleaseIndex.absolutePath),
      publishRootRelativePath: toWorkspaceRelativePath(
        workspaceRoot,
        path.dirname(resolvedReleaseIndex.absolutePath)
      )
    };
  }

  return {
    publishRoot: path.dirname(ledgerSourcePath),
    publishRootRelativePath: toWorkspaceRelativePath(
      workspaceRoot,
      path.dirname(ledgerSourcePath)
    )
  };
}

function ensureOutputDoesNotPollutePublishRoot(outputDir, publishRoot) {
  const resolvedOutputDir = path.resolve(outputDir);
  const resolvedPublishRoot = path.resolve(publishRoot);
  if (pathIsWithinRoot(resolvedPublishRoot, resolvedOutputDir)) {
    fail(
      `Output directory ${resolvedOutputDir} must not live inside the publish directory ${resolvedPublishRoot}.`
    );
  }
}

export function buildReleaseWitnessPack({
  ledgerPath = "release-publish/release-evidence-ledger.json",
  outputDir = "release-witness",
  githubReleaseSnapshotPath = "",
  workspaceRoot = process.cwd(),
  boundaryRepoRoot = workspaceRoot
}) {
  const resolvedOutputDir = resolveWitnessPath(workspaceRoot, outputDir);
  const resolvedGitHubReleaseSnapshotPath = githubReleaseSnapshotPath
    ? resolveWitnessPath(workspaceRoot, githubReleaseSnapshotPath)
    : "";
  const resolvedLedger = resolveWorkspaceOwnedPath(workspaceRoot, ledgerPath);
  ensure(resolvedLedger.ok, resolvedLedger.reason);
  ensure(
    fs.existsSync(resolvedLedger.absolutePath),
    `Release evidence ledger is missing: ${resolvedLedger.workspaceRelativePath}.`
  );

  const parsedLedger = tryReadJson(resolvedLedger.absolutePath);
  ensure(parsedLedger.ok, `Could not parse release evidence ledger: ${parsedLedger.error}`);
  validateLedger(parsedLedger.value);
  const ledger = parsedLedger.value;

  const { publishRoot, publishRootRelativePath } = derivePublishRoot(
    workspaceRoot,
    ledger,
    resolvedLedger.absolutePath
  );
  ensureOutputDoesNotPollutePublishRoot(resolvedOutputDir, publishRoot);
  resetManagedOutputPaths(resolvedOutputDir);

  const localEvidenceEntries = [];
  const localEvidenceSources = new Map();

  const ledgerEvidence = copyWorkspaceEvidence({
    id: "release_evidence_ledger",
    label: "Release evidence ledger",
    kind: "release-evidence-ledger",
    workspaceRoot,
    outputDir: resolvedOutputDir,
    workspaceRelativePath: resolvedLedger.workspaceRelativePath
  });
  localEvidenceEntries.push(ledgerEvidence.record);
  localEvidenceSources.set("release_evidence_ledger", ledgerEvidence);

  for (const descriptor of buildStagedManifestDescriptors(ledger)) {
    const copied = copyWorkspaceEvidence({
      id: descriptor.id,
      label: descriptor.label,
      kind: descriptor.kind,
      workspaceRoot,
      outputDir: resolvedOutputDir,
      workspaceRelativePath: descriptor.workspaceRelativePath,
      missingReason:
        descriptor.workspaceRelativePath && descriptor.workspaceRelativePath.length > 0
          ? `The staged manifest referenced by the release ledger is missing from the current checkout: ${descriptor.workspaceRelativePath}.`
          : "The release ledger did not provide a staged manifest pointer for this variant."
    });
    localEvidenceEntries.push(copied.record);
    localEvidenceSources.set(descriptor.id, copied);
  }

  const releaseIndexPath = ledger?.publish_evidence?.release_index?.workspace_relative_path ?? null;
  const releaseIndexEvidence = copyWorkspaceEvidence({
    id: "release_index",
    label: "Published release index",
    kind: "publish-manifest",
    workspaceRoot,
    outputDir: resolvedOutputDir,
    workspaceRelativePath: releaseIndexPath,
    missingReason:
      releaseIndexPath && releaseIndexPath.length > 0
        ? `release-index.json is missing from the current checkout: ${releaseIndexPath}.`
        : "The release ledger did not provide a release-index.json pointer."
  });
  localEvidenceEntries.push(releaseIndexEvidence.record);
  localEvidenceSources.set("release_index", releaseIndexEvidence);

  const latestPath = ledger?.publish_evidence?.latest_json?.workspace_relative_path || "release-publish/latest.json";
  const latestApplicable = Boolean(ledger.sign_updater || ledger?.publish_evidence?.latest_json);
  const latestEvidence = copyWorkspaceEvidence({
    id: "latest_json",
    label: "Published updater manifest",
    kind: "updater-manifest",
    workspaceRoot,
    outputDir: resolvedOutputDir,
    workspaceRelativePath: latestPath,
    applicable: latestApplicable,
    missingReason:
      ledger.sign_updater
        ? `latest.json is expected for a signed updater release, but is missing from the current checkout: ${latestPath}.`
        : "latest.json is optional for updater-disabled releases."
  });
  localEvidenceEntries.push(latestEvidence.record);
  localEvidenceSources.set("latest_json", latestEvidence);

  const boundaryReport = verifyReleaseBoundaryRegressions({ repoRoot: boundaryRepoRoot });
  const boundaryOutputPath = path.join(
    resolvedOutputDir,
    BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH
  );
  fs.mkdirSync(path.dirname(boundaryOutputPath), { recursive: true });
  fs.writeFileSync(boundaryOutputPath, `${JSON.stringify(boundaryReport, null, 2)}\n`);
  const boundaryCopiedStats = fs.statSync(boundaryOutputPath);
  localEvidenceEntries.push({
    id: "release_boundary_report",
    label: "Release boundary regression report",
    kind: "boundary-report",
    derivation: "local",
    workspace_relative_path: null,
    status: "copied",
    copied_output_relative_path: toPortablePath(BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH),
    copied_size_bytes: boundaryCopiedStats.size,
    copied_sha256: sha256File(boundaryOutputPath),
    missing_reason: null,
    notes: ["This report is derived locally from the current repo checkout during witness generation."]
  });

  const stagedManifestParses = [...localEvidenceSources.entries()]
    .filter(([id]) => id.startsWith("staged_manifest_"))
    .map(([id, entry]) => {
      if (entry.record.status !== "copied" || !entry.sourceAbsolutePath) {
        return {
          id,
          ok: false,
          error: entry.record.missing_reason || "Staged manifest was not copied."
        };
      }

      const parsed = tryReadJson(entry.sourceAbsolutePath);
      if (!parsed.ok) {
        return { id, ok: false, error: parsed.error };
      }

      return {
        id,
        ok: true,
        manifest: normalizeManifest(parsed.value)
      };
    });
  const stagedManifestNotes = stagedManifestParses
    .filter((entry) => !entry.ok)
    .map((entry) => `Could not parse ${entry.id}: ${entry.error}`);
  const stagedManifests = stagedManifestParses
    .filter((entry) => entry.ok && entry.manifest.variant)
    .map((entry) => entry.manifest)
    .sort((left, right) => left.variant.localeCompare(right.variant));

  let normalizedReleaseIndex = null;
  const releaseIndexNotes = [];
  if (
    releaseIndexEvidence.record.status === "copied" &&
    releaseIndexEvidence.sourceAbsolutePath
  ) {
    const parsed = tryReadJson(releaseIndexEvidence.sourceAbsolutePath);
    if (parsed.ok) {
      normalizedReleaseIndex = normalizeReleaseIndex(parsed.value);
    } else {
      releaseIndexNotes.push(`Could not parse release-index.json: ${parsed.error}`);
    }
  } else if (releaseIndexEvidence.record.status === "missing") {
    releaseIndexNotes.push(releaseIndexEvidence.record.missing_reason);
  }

  let latestPayload = null;
  const latestNotes = [];
  if (latestEvidence.record.status === "copied" && latestEvidence.sourceAbsolutePath) {
    const parsed = tryReadJson(latestEvidence.sourceAbsolutePath);
    if (parsed.ok) {
      latestPayload = parsed.value;
    } else {
      latestNotes.push(`Could not parse latest.json: ${parsed.error}`);
    }
  } else if (latestEvidence.record.status === "missing") {
    latestNotes.push(latestEvidence.record.missing_reason);
  }

  const manifestComparison = compareManifestSets({
    stagedManifests,
    releaseIndexManifests: normalizedReleaseIndex?.manifests ?? []
  });
  manifestComparison.notes = [...manifestComparison.notes, ...stagedManifestNotes, ...releaseIndexNotes];

  const publishInventory = buildPublishInventory({ workspaceRoot, publishRoot });
  const publishDirectoryComparison = comparePublishInventory({
    manifestSourceManifests:
      normalizedReleaseIndex?.manifests?.length > 0
        ? normalizedReleaseIndex.manifests
        : stagedManifests,
    manifestSource:
      normalizedReleaseIndex?.manifests?.length > 0
        ? "release-index.json"
        : "staged-release-manifests",
    publishInventory,
    signUpdater: Boolean(ledger.sign_updater)
  });
  publishDirectoryComparison.notes = [
    ...publishDirectoryComparison.notes,
    ...releaseIndexNotes,
    ...(normalizedReleaseIndex?.manifests?.length > 0 ? [] : stagedManifestNotes)
  ];

  const updaterProvenance = buildUpdaterProvenance({
    manifests:
      normalizedReleaseIndex?.manifests?.length > 0
        ? normalizedReleaseIndex.manifests
        : stagedManifests,
    latestPayload,
    latestStatus: latestEvidence.record.status,
    publishRoot,
    releaseTag: ledger.release_tag,
    repo: typeof ledger.repo === "string" ? ledger.repo : "",
    signUpdater: Boolean(ledger.sign_updater),
    releaseNotes: typeof ledger.notes === "string" ? ledger.notes : ""
  });
  updaterProvenance.notes = [
    ...updaterProvenance.notes,
    ...latestNotes,
    ...(normalizedReleaseIndex?.manifests?.length > 0 ? [] : stagedManifestNotes)
  ];

  const externalEvidence = [];
  let externalReleaseState = {
    derivation: "optional-external",
    provided: false,
    status: "not_provided",
    release: null,
    asset_delta_vs_local_publish: null,
    notes: ["No GitHub release snapshot was supplied."]
  };

  if (resolvedGitHubReleaseSnapshotPath) {
    ensure(
      fs.existsSync(resolvedGitHubReleaseSnapshotPath),
      `GitHub release snapshot is missing: ${resolvedGitHubReleaseSnapshotPath}`
    );
    const snapshotParse = tryReadJson(resolvedGitHubReleaseSnapshotPath);
    ensure(snapshotParse.ok, `Could not parse GitHub release snapshot: ${snapshotParse.error}`);
    const normalizedSnapshot = normalizeGitHubReleaseSnapshot(snapshotParse.value);
    const copiedSnapshot = copyFileToOutput({
      sourcePath: resolvedGitHubReleaseSnapshotPath,
      outputDir: resolvedOutputDir,
      outputRelativePath: GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH
    });
    externalEvidence.push({
      id: "github_release_snapshot",
      label: "GitHub release snapshot",
      kind: "github-release-snapshot",
      derivation: "optional-external",
      status: "copied",
      copied_output_relative_path: copiedSnapshot.output_relative_path,
      copied_size_bytes: copiedSnapshot.size_bytes,
      copied_sha256: copiedSnapshot.sha256,
      missing_reason: null,
      notes: [
        "This external state is optional and was copied from a supplied JSON snapshot instead of a live network request."
      ]
    });
    externalReleaseState = {
      derivation: "optional-external",
      provided: true,
      status: "ok",
      release: {
        tag_name: normalizedSnapshot.tag_name,
        name: normalizedSnapshot.name,
        draft: normalizedSnapshot.draft,
        prerelease: normalizedSnapshot.prerelease,
        html_url: normalizedSnapshot.html_url,
        created_at: normalizedSnapshot.created_at,
        published_at: normalizedSnapshot.published_at,
        asset_count: normalizedSnapshot.assets.length,
        assets: normalizedSnapshot.assets
      },
      asset_delta_vs_local_publish: compareGitHubReleaseSnapshot({
        snapshot: normalizedSnapshot,
        publishInventory,
        releaseTag: ledger.release_tag
      }),
      notes: []
    };
    if (externalReleaseState.asset_delta_vs_local_publish.status !== "ok") {
      externalReleaseState.status = "warning";
    }
  } else {
    externalEvidence.push({
      id: "github_release_snapshot",
      label: "GitHub release snapshot",
      kind: "github-release-snapshot",
      derivation: "optional-external",
      status: "not_provided",
      copied_output_relative_path: null,
      copied_size_bytes: null,
      copied_sha256: null,
      missing_reason: null,
      notes: ["This witness pack did not include optional external GitHub release state."]
    });
  }

  const copiedLocalEvidenceCount = localEvidenceEntries.filter(
    (record) => record.status === "copied"
  ).length;
  const missingLocalEvidenceCount = localEvidenceEntries.filter(
    (record) => record.status === "missing"
  ).length;
  const notApplicableLocalEvidenceCount = localEvidenceEntries.filter(
    (record) => record.status === "not_applicable"
  ).length;
  const copiedExternalEvidenceCount = externalEvidence.filter(
    (record) => record.status === "copied"
  ).length;
  const notProvidedExternalEvidenceCount = externalEvidence.filter(
    (record) => record.status === "not_provided"
  ).length;

  const status =
    missingLocalEvidenceCount > 0 ||
    boundaryReport.status !== "ok" ||
    manifestComparison.status !== "ok" ||
    publishDirectoryComparison.status !== "ok" ||
    updaterProvenance.status === "warning" ||
    externalReleaseState.status === "warning"
      ? "warning"
      : "ok";

  return {
    format_version: RELEASE_WITNESS_FORMAT_VERSION,
    status,
    release_tag: ledger.release_tag,
    repo: typeof ledger.repo === "string" ? ledger.repo : null,
    public_safe: true,
    sign_updater: Boolean(ledger.sign_updater),
    release_notes: {
      present: typeof ledger.notes === "string" && ledger.notes.length > 0,
      text: typeof ledger.notes === "string" ? ledger.notes : "",
      sha256:
        typeof ledger.notes === "string" && ledger.notes.length > 0
          ? sha256Text(ledger.notes)
          : null
    },
    workflow_context: normalizeWorkflowContext(ledger.workflow_context),
    local_evidence: localEvidenceEntries,
    copied_local_evidence_count: copiedLocalEvidenceCount,
    missing_local_evidence_count: missingLocalEvidenceCount,
    not_applicable_local_evidence_count: notApplicableLocalEvidenceCount,
    external_evidence: externalEvidence,
    copied_external_evidence_count: copiedExternalEvidenceCount,
    not_provided_external_evidence_count: notProvidedExternalEvidenceCount,
    local_publish_inventory: {
      derivation: "local",
      source_workspace_relative_root: publishRootRelativePath,
      file_count: publishInventory.length,
      files: publishInventory
    },
    publish_manifest_delta: {
      derivation: "local",
      release_index_vs_staged_manifests: manifestComparison,
      publish_directory_vs_manifest_inventory: publishDirectoryComparison
    },
    updater_provenance: {
      derivation: "local",
      ...updaterProvenance
    },
    boundary_regression: {
      derivation: "local",
      status: boundaryReport.status,
      checked_files: Array.isArray(boundaryReport.checkedFiles)
        ? boundaryReport.checkedFiles
        : [],
      checks: Array.isArray(boundaryReport.checks) ? boundaryReport.checks : []
    },
    optional_github_release_state: externalReleaseState
  };
}

export function writeReleaseWitnessPack({
  workspaceRoot = process.cwd(),
  outputDir = "release-witness",
  ...options
} = {}) {
  const resolvedOutputDir = resolveWitnessPath(workspaceRoot, outputDir);
  const witness = buildReleaseWitnessPack({
    workspaceRoot,
    outputDir: resolvedOutputDir,
    ...options
  });
  const outputPath = path.join(resolvedOutputDir, RELEASE_WITNESS_FILE_NAME);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(witness, null, 2)}\n`);

  return {
    witness,
    outputPath
  };
}

function runReleaseWitnessPackCli({ argv = process.argv, env = process.env } = {}) {
  const ledgerPath = readOption(
    "ledger-path",
    env.RELEASE_WITNESS_LEDGER_PATH || "release-publish/release-evidence-ledger.json",
    argv
  );
  const outputDir = readOption(
    "output-dir",
    env.RELEASE_WITNESS_OUTPUT_DIR || "release-witness",
    argv
  );
  const githubReleaseSnapshotPath = readOption(
    "github-release-snapshot",
    env.GITHUB_RELEASE_SNAPSHOT_PATH || "",
    argv
  );

  const result = writeReleaseWitnessPack({
    ledgerPath,
    outputDir,
    githubReleaseSnapshotPath,
    workspaceRoot: process.cwd(),
    boundaryRepoRoot: process.cwd()
  });

  console.log(
    `Wrote release witness pack for ${result.witness.release_tag} to ${result.outputPath}: ${result.witness.copied_local_evidence_count} local evidence files copied, ${result.witness.missing_local_evidence_count} missing, status ${result.witness.status}.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runReleaseWitnessPackCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
