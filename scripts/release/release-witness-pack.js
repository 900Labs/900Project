#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { readBooleanOption, readOption } from "./cli-options.js";
import { listFilesRecursive, validateStagedFileName } from "./release-artifacts.js";
import { verifyReleaseBoundaryRegressions } from "./release-boundary-regressions.js";
import { readReleaseScope, releaseVariantsForScope } from "./release-scope.js";
import { verifyReleaseManifests } from "./release-verification.js";
import {
  assertNoSymlinkComponents,
  assertSafeInputPath,
  buildAtomicPublicSafeArtifact,
  canonicalizePotentialPath,
  inspectSafeTree,
  RELEASE_SOURCE_INVENTORY_LIMITS,
  pathIsWithinRoot as canonicalPathIsWithinRoot,
  readSafeJson,
  readSafeText,
  sha256File,
  sha256LargeFile
} from "../public-safe-artifacts.js";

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
  try {
    assertNoSymlinkComponents(absolutePath, { allowMissing: true });
    const canonicalWorkspaceRoot = assertSafeInputPath(workspaceRoot, { kind: "directory" });
    const canonicalPath = canonicalizePotentialPath(absolutePath);
    if (!canonicalPathIsWithinRoot(canonicalWorkspaceRoot, canonicalPath)) {
      return {
        ok: false,
        reason: `Refused to read ${workspaceRelativePath} because it escapes the canonical workspace root.`
      };
    }
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error)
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
  return readSafeJson(filePath);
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
  notes = [],
  expectedPointer = null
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
    if (typeof workspaceRelativePath === "string" && workspaceRelativePath.trim().length > 0) {
      fail(resolved.reason);
    }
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
  const sourceStats = fs.lstatSync(assertSafeInputPath(resolved.absolutePath, { kind: "file" }));
  const sourceDigest = sha256File(resolved.absolutePath);
  if (expectedPointer) {
    ensure(
      expectedPointer.size_bytes === sourceStats.size && expectedPointer.sha256 === sourceDigest,
      `Release ledger pointer digest or size mismatch: ${resolved.workspaceRelativePath}`
    );
  }
  const sourcePayload = readJson(resolved.absolutePath);
  const normalizedPayload = normalizeLocalEvidencePayload(kind, sourcePayload);
  const outputRelativePath = path.join("evidence", resolved.workspaceRelativePath);
  const outputPath = path.join(outputDir, outputRelativePath);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(normalizedPayload, null, 2)}\n`, { flag: "wx" });
  const copied = {
    output_relative_path: toPortablePath(outputRelativePath),
    size_bytes: fs.lstatSync(outputPath).size,
    sha256: sha256File(outputPath)
  };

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

function normalizePointer(pointer) {
  return {
    workspace_relative_path: pointer.workspace_relative_path,
    size_bytes: pointer.size_bytes,
    sha256: pointer.sha256
  };
}

function normalizeLatestPayload(payload) {
  ensure(isRecord(payload), "latest.json must be an object");
  const platforms = isRecord(payload.platforms) ? payload.platforms : {};
  return {
    version: typeof payload.version === "string" ? payload.version : null,
    notes: typeof payload.notes === "string" ? payload.notes : "",
    pub_date: typeof payload.pub_date === "string" ? payload.pub_date : null,
    platforms: Object.fromEntries(
      Object.entries(platforms)
        .map(([target, entry]) => {
          ensure(isRecord(entry), `latest.json platform ${target} must be an object`);
          return [
            target,
            {
              signature: typeof entry.signature === "string" ? entry.signature : null,
              url: typeof entry.url === "string" ? entry.url : null
            }
          ];
        })
        .sort(([left], [right]) => left.localeCompare(right))
    )
  };
}

function normalizeLedgerPayload(payload) {
  const releaseScope = validateLedger(payload);
  return {
    schema_version: payload.schema_version,
    release_tag: payload.release_tag,
    release_scope: releaseScope,
    repo: typeof payload.repo === "string" ? payload.repo : null,
    sign_updater: Boolean(payload.sign_updater),
    notes: typeof payload.notes === "string" ? payload.notes : "",
    workflow_context: normalizeWorkflowContext(payload.workflow_context),
    variant_evidence: payload.variant_evidence.map((entry) => ({
      variant: typeof entry?.variant === "string" ? entry.variant : null,
      manifest: normalizePointer(entry?.manifest)
    })),
    publish_evidence: {
      release_index: normalizePointer(payload.publish_evidence.release_index),
      latest_json: payload.publish_evidence.latest_json
        ? normalizePointer(payload.publish_evidence.latest_json)
        : null,
      upload_candidates: payload.publish_evidence.upload_candidates.map((entry) =>
        normalizePointer(entry)
      )
    }
  };
}

function normalizeLocalEvidencePayload(kind, payload) {
  switch (kind) {
    case "release-evidence-ledger":
      return normalizeLedgerPayload(payload);
    case "staged-manifest":
      return normalizeManifest(payload);
    case "publish-manifest":
      return normalizeReleaseIndex(payload);
    case "updater-manifest":
      return normalizeLatestPayload(payload);
    default:
      fail(`Unsupported local release evidence kind: ${kind}`);
  }
}

function validateManifestShape(manifest) {
  ensure(isRecord(manifest), "Release manifest must be a JSON object");
  for (const field of ["release_tag", "variant", "platform"]) {
    ensure(
      typeof manifest[field] === "string" && manifest[field].length > 0,
      `Release manifest must include ${field}`
    );
  }
  ensure(
    manifest.windows_flavor === null || typeof manifest.windows_flavor === "string",
    "Release manifest windows_flavor must be a string or null"
  );
  ensure(
    typeof manifest.include_updater_artifacts === "boolean",
    "Release manifest include_updater_artifacts must be a boolean"
  );
  ensure(
    Array.isArray(manifest.artifacts) && manifest.artifacts.length > 0,
    `Release manifest ${manifest.variant} must include artifacts`
  );
  const stagedNames = new Set();
  for (const artifact of manifest.artifacts) {
    ensure(isRecord(artifact), `Release manifest ${manifest.variant} contains an invalid artifact`);
    for (const field of [
      "file_name",
      "staged_file_name",
      "source_relative_path",
      "kind",
      "platform",
      "variant"
    ]) {
      ensure(
        typeof artifact[field] === "string" && artifact[field].length > 0,
        `Release artifact in ${manifest.variant} must include ${field}`
      );
    }
    validateStagedFileName(artifact.staged_file_name);
    ensure(
      !stagedNames.has(artifact.staged_file_name),
      `Release manifest ${manifest.variant} contains duplicate staged file ${artifact.staged_file_name}`
    );
    stagedNames.add(artifact.staged_file_name);
    ensure(
      artifact.platform === manifest.platform && artifact.variant === manifest.variant,
      `Release artifact ${artifact.staged_file_name} does not match its manifest platform and variant`
    );
    ensure(
      (artifact.windows_flavor ?? null) === manifest.windows_flavor,
      `Release artifact ${artifact.staged_file_name} does not match its manifest windows flavor`
    );
    ensure(
      Number.isInteger(artifact.size_bytes) && artifact.size_bytes > 0,
      `Release artifact ${artifact.staged_file_name} must include a positive integer size`
    );
    ensure(
      /^[a-f0-9]{64}$/.test(artifact.sha256),
      `Release artifact ${artifact.staged_file_name} must include a valid sha256`
    );
    for (const field of ["subject_file_name", "subject_staged_file_name", "updater_target"]) {
      ensure(
        artifact[field] === null || typeof artifact[field] === "string",
        `Release artifact ${artifact.staged_file_name} ${field} must be a string or null`
      );
    }
  }
}

function normalizeArtifact(artifact) {
  validateStagedFileName(artifact.staged_file_name);
  if (artifact.subject_staged_file_name !== null) {
    validateStagedFileName(artifact.subject_staged_file_name, "subject_staged_file_name");
  }
  return {
    file_name: artifact.file_name,
    staged_file_name: artifact.staged_file_name,
    source_relative_path: artifact.source_relative_path,
    kind: artifact.kind,
    platform: artifact.platform,
    variant: artifact.variant,
    windows_flavor: artifact.windows_flavor,
    subject_file_name: artifact.subject_file_name,
    subject_staged_file_name: artifact.subject_staged_file_name,
    updater_target: artifact.updater_target,
    size_bytes: artifact.size_bytes,
    sha256: artifact.sha256
  };
}

function normalizeManifest(manifest) {
  validateManifestShape(manifest);
  return {
    release_tag: manifest.release_tag,
    variant: manifest.variant,
    platform: manifest.platform,
    windows_flavor: manifest.windows_flavor,
    include_updater_artifacts: manifest.include_updater_artifacts,
    artifacts: manifest.artifacts
      .map((artifact) => normalizeArtifact(artifact))
      .sort((left, right) => left.staged_file_name.localeCompare(right.staged_file_name))
  };
}

function normalizeReleaseIndex(payload) {
  ensure(isRecord(payload), "release-index.json must be an object");
  ensure(
    typeof payload.release_tag === "string" && payload.release_tag.length > 0,
    "release-index.json must include a release_tag"
  );
  ensure(Array.isArray(payload.manifests), "release-index.json must include manifests");
  const { release_scope: releaseScope = "all" } = payload;
  releaseVariantsForScope(releaseScope);
  return {
    release_tag: payload.release_tag,
    release_scope: releaseScope,
    generated_at: typeof payload?.generated_at === "string" ? payload.generated_at : null,
    manifests: payload.manifests
      .map((manifest) => normalizeManifest(manifest))
      .sort((left, right) => left.variant.localeCompare(right.variant))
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

  ensure(typeof payload.tag_name === "string", "GitHub release snapshot tag_name must be a string");
  ensure(typeof payload.draft === "boolean", "GitHub release snapshot draft must be a boolean");
  ensure(typeof payload.prerelease === "boolean", "GitHub release snapshot prerelease must be a boolean");
  const assets = payload.assets.map((asset, index) => {
    ensure(isRecord(asset) && typeof asset.name === "string", `GitHub release asset ${index} must have a name`);
    ensure(Number.isInteger(asset.size) && asset.size >= 0, `GitHub release asset ${asset.name} size must be a nonnegative integer`);
    return {
      name: asset.name,
      size_bytes: asset.size,
      sha256: normalizeDigest(asset.digest ?? asset.sha256),
      content_type: typeof asset.content_type === "string" ? asset.content_type : null,
      browser_download_url:
        typeof asset.browser_download_url === "string" ? asset.browser_download_url : null,
      download_count:
        Number.isInteger(asset.download_count) && asset.download_count >= 0
          ? asset.download_count
          : null,
      created_at: typeof asset.created_at === "string" ? asset.created_at : null,
      updated_at: typeof asset.updated_at === "string" ? asset.updated_at : null
    };
  });
  return {
    tag_name: typeof payload.tag_name === "string" ? payload.tag_name : null,
    name: typeof payload.name === "string" ? payload.name : null,
    draft: Boolean(payload.draft),
    prerelease: Boolean(payload.prerelease),
    html_url: typeof payload.html_url === "string" ? payload.html_url : null,
    created_at: typeof payload.created_at === "string" ? payload.created_at : null,
    published_at: typeof payload.published_at === "string" ? payload.published_at : null,
    assets: assets.sort((left, right) => left.name.localeCompare(right.name))
  };
}

function normalizeWorkflowContext(workflowContext) {
  if (!isRecord(workflowContext)) {
    return {
      workflow_name: null,
      workflow_run_id: null,
      workflow_run_url: null,
      workflow_sha: null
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
        : null,
    workflow_sha:
      /^[a-f0-9]{40}$/.test(workflowContext.workflow_sha ?? "")
        ? workflowContext.workflow_sha
        : null
  };
}

function normalizeBoundaryReport(report) {
  const normalized = structuredClone(report);
  for (const check of normalized.checks ?? []) {
    if (Array.isArray(check?.detail?.appleSecretEnvKeys)) {
      check.detail.appleSensitiveEnvKeys = check.detail.appleSecretEnvKeys;
      delete check.detail.appleSecretEnvKeys;
    }
    const scopedSteps = check?.detail?.workflowSecretSteps;
    if (!isRecord(scopedSteps)) {
      continue;
    }
    check.detail.workflowSensitiveSteps = {
      apple: Array.isArray(scopedSteps.apple) ? scopedSteps.apple : [],
      updater: Array.isArray(scopedSteps.updater) ? scopedSteps.updater : [],
      releasePublish: Array.isArray(scopedSteps.releasePublishToken)
        ? scopedSteps.releasePublishToken
        : []
    };
    delete check.detail.workflowSecretSteps;
  }
  return normalized;
}

function compareManifestSets({ stagedManifests, releaseIndexManifests }) {
  const duplicateValues = (values) =>
    [...new Set(values.filter((value, index) => values.indexOf(value) !== index))].sort();
  const duplicates = {
    duplicate_staged_variants: duplicateValues(stagedManifests.map((entry) => entry.variant)),
    duplicate_release_index_variants: duplicateValues(
      releaseIndexManifests.map((entry) => entry.variant)
    ),
    duplicate_staged_artifacts: duplicateValues(
      stagedManifests.flatMap((manifest) =>
        manifest.artifacts.map((artifact) => artifact.staged_file_name)
      )
    ),
    duplicate_release_index_artifacts: duplicateValues(
      releaseIndexManifests.flatMap((manifest) =>
        manifest.artifacts.map((artifact) => artifact.staged_file_name)
      )
    )
  };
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
      ...duplicates,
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
      ...duplicates,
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
    artifactFieldMismatches.length > 0 ||
    Object.values(duplicates).some((values) => values.length > 0)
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
    ...duplicates,
    notes: []
  };
}

function buildPublishInventory({ workspaceRoot, publishRoot }) {
  if (!publishRoot || !fs.existsSync(publishRoot)) {
    return [];
  }

  inspectSafeTree(publishRoot, RELEASE_SOURCE_INVENTORY_LIMITS);
  return listFilesRecursive(publishRoot).map((absolutePath) => {
    const publishRelativePath = toPortablePath(path.relative(publishRoot, absolutePath));
    const stats = fs.lstatSync(absolutePath);
    return {
      file_name: publishRelativePath,
      workspace_relative_path: toWorkspaceRelativePath(workspaceRoot, absolutePath),
      size_bytes: stats.size,
      sha256: sha256LargeFile(absolutePath)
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
        ? readSafeText(signatureFilePath).trim()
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
  const duplicateAssetNames = [
    ...new Set(
      snapshot.assets
        .map((asset) => asset.name)
        .filter((name, index, names) => names.indexOf(name) !== index)
    )
  ].sort();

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
    duplicateAssetNames.length > 0 ||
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
    assets_without_snapshot_digest: assetsWithoutSnapshotDigest.sort(),
    duplicate_asset_names: duplicateAssetNames
  };
}

function validateLedger(ledger, expectedScope) {
  ensure(isRecord(ledger), "Release evidence ledger must be a JSON object.");
  ensure(
    ledger.schema_version === 1,
    `Unsupported release evidence ledger schema version: ${ledger.schema_version ?? "unknown"}`
  );
  ensure(
    typeof ledger.release_tag === "string" && ledger.release_tag.length > 0,
    "Release evidence ledger must include a release_tag."
  );
  const { release_scope: releaseScope = "all" } = ledger;
  const expectedVariants = releaseVariantsForScope(releaseScope);
  if (expectedScope !== undefined) {
    releaseVariantsForScope(expectedScope);
    ensure(
      releaseScope === expectedScope,
      `Release evidence ledger scope ${releaseScope} does not match expected release scope ${expectedScope}.`
    );
  }
  ensure(
    Array.isArray(ledger.variant_evidence),
    "Release evidence ledger must include variant_evidence."
  );
  ensure(
    isRecord(ledger.publish_evidence),
    "Release evidence ledger must include publish_evidence."
  );
  const validatePointer = (pointer, label, { required = true } = {}) => {
    if (!required && (pointer === null || pointer === undefined)) {
      return;
    }
    ensure(isRecord(pointer), `${label} must be an evidence pointer`);
    ensure(
      typeof pointer.workspace_relative_path === "string" &&
        pointer.workspace_relative_path.length > 0,
      `${label} must include workspace_relative_path`
    );
    ensure(
      Number.isInteger(pointer.size_bytes) && pointer.size_bytes >= 0,
      `${label} must include a nonnegative integer size_bytes`
    );
    ensure(/^[a-f0-9]{64}$/.test(pointer.sha256), `${label} must include a valid sha256`);
  };
  const variants = new Set();
  const manifestPaths = new Set();
  for (const entry of ledger.variant_evidence) {
    ensure(isRecord(entry), "Release evidence ledger variant entry must be an object");
    ensure(
      typeof entry.variant === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.variant),
      "Release evidence ledger variants must be nonempty slugs"
    );
    ensure(!variants.has(entry.variant), `Duplicate release evidence variant: ${entry.variant}`);
    variants.add(entry.variant);
    validatePointer(entry.manifest, `Release evidence variant ${entry.variant} manifest`);
    ensure(
      !manifestPaths.has(entry.manifest.workspace_relative_path),
      `Duplicate staged manifest pointer: ${entry.manifest.workspace_relative_path}`
    );
    manifestPaths.add(entry.manifest.workspace_relative_path);
  }
  ensure(
    variants.size === expectedVariants.length && expectedVariants.every((variant) => variants.has(variant)),
    `Release evidence ledger variants do not match release scope ${releaseScope}.`
  );
  validatePointer(ledger.publish_evidence.release_index, "Release evidence release_index");
  validatePointer(ledger.publish_evidence.latest_json, "Release evidence latest_json", {
    required: Boolean(ledger.sign_updater)
  });
  ensure(
    Array.isArray(ledger.publish_evidence.upload_candidates),
    "Release evidence ledger upload_candidates must be an array"
  );
  const uploadPaths = new Set();
  for (const candidate of ledger.publish_evidence.upload_candidates) {
    validatePointer(candidate, "Release evidence upload candidate");
    ensure(
      !uploadPaths.has(candidate.workspace_relative_path),
      `Duplicate release upload candidate: ${candidate.workspace_relative_path}`
    );
    uploadPaths.add(candidate.workspace_relative_path);
  }
  return releaseScope;
}

function buildStagedManifestDescriptors(ledger) {
  return [...ledger.variant_evidence]
    .sort((left, right) => String(left.variant).localeCompare(String(right.variant)))
    .map((variantEvidence) => ({
      id: `staged_manifest_${String(variantEvidence.variant).replace(/-/g, "_")}`,
      label: `${variantEvidence.variant} staged release manifest`,
      kind: "staged-manifest",
      workspaceRelativePath: variantEvidence?.manifest?.workspace_relative_path ?? null,
      expectedPointer: variantEvidence?.manifest ?? null,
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

function buildReleaseWitnessPackInDirectory({
  ledgerPath = "release-publish/release-evidence-ledger.json",
  outputDir = "release-witness",
  githubReleaseSnapshotPath = "",
  releaseScope,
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
  validateLedger(parsedLedger.value, releaseScope);
  const ledger = parsedLedger.value;

  const { publishRoot, publishRootRelativePath } = derivePublishRoot(
    workspaceRoot,
    ledger,
    resolvedLedger.absolutePath
  );
  assertSafeInputPath(publishRoot, { kind: "directory" });
  ensureOutputDoesNotPollutePublishRoot(resolvedOutputDir, publishRoot);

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
      expectedPointer: descriptor.expectedPointer,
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
    expectedPointer: ledger?.publish_evidence?.release_index ?? null,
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
    expectedPointer: ledger?.publish_evidence?.latest_json ?? null,
    applicable: latestApplicable,
    missingReason:
      ledger.sign_updater
        ? `latest.json is expected for a signed updater release, but is missing from the current checkout: ${latestPath}.`
        : "latest.json is optional for updater-disabled releases."
  });
  localEvidenceEntries.push(latestEvidence.record);
  localEvidenceSources.set("latest_json", latestEvidence);

  const boundaryReport = normalizeBoundaryReport(
    verifyReleaseBoundaryRegressions({ repoRoot: boundaryRepoRoot })
  );
  const boundaryOutputPath = path.join(
    resolvedOutputDir,
    BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH
  );
  fs.mkdirSync(path.dirname(boundaryOutputPath), { recursive: true });
  fs.writeFileSync(boundaryOutputPath, `${JSON.stringify(boundaryReport, null, 2)}\n`, {
    flag: "wx"
  });
  const boundaryCopiedStats = fs.lstatSync(boundaryOutputPath);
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
  if (stagedManifestNotes.length === 0) {
    verifyReleaseManifests(stagedManifests, {
      releaseTag: ledger.release_tag,
      releaseScope,
      signUpdater: Boolean(ledger.sign_updater)
    });
  }

  let normalizedReleaseIndex = null;
  const releaseIndexNotes = [];
  if (
    releaseIndexEvidence.record.status === "copied" &&
    releaseIndexEvidence.sourceAbsolutePath
  ) {
    const parsed = tryReadJson(releaseIndexEvidence.sourceAbsolutePath);
    if (parsed.ok) {
      normalizedReleaseIndex = normalizeReleaseIndex(parsed.value);
      ensure(
        normalizedReleaseIndex.release_scope === releaseScope,
        `release-index.json scope ${normalizedReleaseIndex.release_scope} does not match expected release scope ${releaseScope}.`
      );
      verifyReleaseManifests(normalizedReleaseIndex.manifests, {
        releaseTag: ledger.release_tag,
        releaseScope,
        signUpdater: Boolean(ledger.sign_updater)
      });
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
  manifestComparison.release_index_tag_matches_ledger =
    normalizedReleaseIndex?.release_tag === ledger.release_tag;
  if (manifestComparison.release_index_tag_matches_ledger === false) {
    manifestComparison.status = "warning";
  }
  manifestComparison.notes = [...manifestComparison.notes, ...stagedManifestNotes, ...releaseIndexNotes];

  const publishInventory = buildPublishInventory({ workspaceRoot, publishRoot });
  const publishByWorkspacePath = new Map(
    publishInventory.map((entry) => [entry.workspace_relative_path, entry])
  );
  const expectedUploadPaths = [...publishByWorkspacePath.keys()]
    .filter((workspacePath) => path.basename(workspacePath) !== "release-evidence-ledger.json")
    .sort();
  const ledgerUploadPaths = ledger.publish_evidence.upload_candidates
    .map((pointer) => pointer.workspace_relative_path)
    .sort();
  ensure(
    JSON.stringify(ledgerUploadPaths) === JSON.stringify(expectedUploadPaths),
    "Release evidence upload candidates must exactly match the publish inventory excluding the ledger"
  );
  for (const pointer of ledger.publish_evidence.upload_candidates) {
    const actual = publishByWorkspacePath.get(pointer?.workspace_relative_path);
    ensure(
      actual && actual.size_bytes === pointer.size_bytes && actual.sha256 === pointer.sha256,
      `Release evidence upload candidate does not match publish inventory: ${pointer.workspace_relative_path}`
    );
  }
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
  publishDirectoryComparison.ledger_upload_candidate_mismatches = [];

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
    const snapshotOutputPath = path.join(
      resolvedOutputDir,
      GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH
    );
    fs.mkdirSync(path.dirname(snapshotOutputPath), { recursive: true });
    fs.writeFileSync(snapshotOutputPath, `${JSON.stringify(normalizedSnapshot, null, 2)}\n`, {
      flag: "wx"
    });
    const copiedSnapshot = {
      output_relative_path: toPortablePath(GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH),
      size_bytes: fs.lstatSync(snapshotOutputPath).size,
      sha256: sha256File(snapshotOutputPath)
    };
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
    release_scope: releaseScope,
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
    managed_inventory: [...localEvidenceEntries, ...externalEvidence]
      .filter((record) => record.status === "copied")
      .map((record) => ({
        output_relative_path: record.copied_output_relative_path,
        size_bytes: record.copied_size_bytes,
        sha256: record.copied_sha256
      }))
      .sort((left, right) =>
        left.output_relative_path.localeCompare(right.output_relative_path)
      ),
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

function resolveReleaseWitnessInputs({
  workspaceRoot,
  ledgerPath,
  githubReleaseSnapshotPath,
  releaseScope
}) {
  const resolvedLedger = resolveWorkspaceOwnedPath(workspaceRoot, ledgerPath);
  ensure(resolvedLedger.ok, resolvedLedger.reason);
  const canonicalLedger = assertSafeInputPath(resolvedLedger.absolutePath, { kind: "file" });
  const ledger = readJson(canonicalLedger);
  validateLedger(ledger, releaseScope);
  const { publishRoot } = derivePublishRoot(workspaceRoot, ledger, canonicalLedger);
  const inputPaths = [canonicalLedger, assertSafeInputPath(publishRoot, { kind: "directory" })];
  for (const descriptor of buildStagedManifestDescriptors(ledger)) {
    if (!descriptor.workspaceRelativePath) {
      continue;
    }
    const resolved = resolveWorkspaceOwnedPath(workspaceRoot, descriptor.workspaceRelativePath);
    ensure(resolved.ok, resolved.reason);
    if (fs.existsSync(resolved.absolutePath)) {
      inputPaths.push(assertSafeInputPath(resolved.absolutePath, { kind: "file" }));
    }
  }
  if (githubReleaseSnapshotPath) {
    inputPaths.push(
      assertSafeInputPath(resolveWitnessPath(workspaceRoot, githubReleaseSnapshotPath), {
        kind: "file"
      })
    );
  }
  return inputPaths;
}

export function buildReleaseWitnessPack({
  ledgerPath = "release-publish/release-evidence-ledger.json",
  outputDir = "release-witness",
  githubReleaseSnapshotPath = "",
  releaseScope = "all",
  workspaceRoot = process.cwd(),
  boundaryRepoRoot = workspaceRoot
}) {
  const resolvedOutputDir = resolveWitnessPath(workspaceRoot, outputDir);
  const inputPaths = resolveReleaseWitnessInputs({
    workspaceRoot,
    ledgerPath,
    githubReleaseSnapshotPath,
    releaseScope
  });
  return buildAtomicPublicSafeArtifact({
    outputPath: resolvedOutputDir,
    inputPaths,
    build: (temporaryOutputDir) =>
      buildReleaseWitnessPackInDirectory({
        ledgerPath,
        outputDir: temporaryOutputDir,
        githubReleaseSnapshotPath,
        releaseScope,
        workspaceRoot,
        boundaryRepoRoot
      })
  }).result;
}

export function writeReleaseWitnessPack({
  workspaceRoot = process.cwd(),
  outputDir = "release-witness",
  releaseScope = "all",
  ...options
} = {}) {
  const resolvedOutputDir = resolveWitnessPath(workspaceRoot, outputDir);
  const inputPaths = resolveReleaseWitnessInputs({
    workspaceRoot,
    ledgerPath: options.ledgerPath ?? "release-publish/release-evidence-ledger.json",
    githubReleaseSnapshotPath: options.githubReleaseSnapshotPath ?? "",
    releaseScope
  });
  const atomic = buildAtomicPublicSafeArtifact({
    outputPath: resolvedOutputDir,
    inputPaths,
    build(temporaryOutputDir) {
      const witness = buildReleaseWitnessPackInDirectory({
        workspaceRoot,
        outputDir: temporaryOutputDir,
        releaseScope,
        ...options
      });
      fs.writeFileSync(
        path.join(temporaryOutputDir, RELEASE_WITNESS_FILE_NAME),
        `${JSON.stringify(witness, null, 2)}\n`,
        { flag: "wx" }
      );
      return witness;
    }
  });
  const witness = atomic.result;
  const outputPath = path.join(atomic.outputPath, RELEASE_WITNESS_FILE_NAME);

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
  const strict = readBooleanOption("strict", env.RELEASE_WITNESS_STRICT ?? false, argv);
  const releaseScope = readReleaseScope(argv, env);

  const result = writeReleaseWitnessPack({
    ledgerPath,
    outputDir,
    githubReleaseSnapshotPath,
    releaseScope,
    workspaceRoot: process.cwd(),
    boundaryRepoRoot: process.cwd()
  });

  console.log(
    `Wrote release witness pack for ${result.witness.release_tag} to ${result.outputPath}: ${result.witness.copied_local_evidence_count} local evidence files copied, ${result.witness.missing_local_evidence_count} missing, status ${result.witness.status}.`
  );

  return {
    strict,
    status: result.witness.status,
    exitCode:
      strict && result.witness.status === "warning"
        ? 1
        : 0
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const cliResult = runReleaseWitnessPackCli();
    if (cliResult.exitCode !== 0) {
      console.error(
        `Release witness pack status is "${cliResult.status}"; failing because --strict was requested.`
      );
      process.exit(cliResult.exitCode);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
