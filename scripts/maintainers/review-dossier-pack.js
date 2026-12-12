#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH,
  FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION
} from "./fixture-provenance-ledger.js";
import {
  ISSUE_KIT_FILE_NAME,
  ISSUE_KIT_FORMAT_VERSION
} from "./issue-reproduction-kit.js";
import {
  RELEASE_WITNESS_FILE_NAME,
  RELEASE_WITNESS_FORMAT_VERSION
} from "../release/release-witness-pack.js";
import {
  RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME,
  RECOVERY_INCIDENT_FIXTURE_PACK_FORMAT_VERSION
} from "./recovery-incident-fixtures.js";
import { readOption } from "../release/cli-options.js";
import { VALIDATION_RECEIPT_FORMAT_VERSION } from "./validation-receipts.js";
import { FIXTURE_PROVENANCE_FAMILIES } from "../fixture-provenance-families.js";
import {
  assertNoSymlinkComponents,
  assertSafeInputPath,
  buildAtomicPublicSafeArtifact,
  copySafeFile,
  copySafeTree,
  inspectSafeTree,
  pathIsWithinRoot as canonicalPathIsWithinRoot,
  readSafeJson,
  sha256File
} from "../public-safe-artifacts.js";

export const REVIEW_DOSSIER_PACK_FORMAT_VERSION = 1;
export const REVIEW_DOSSIER_GUIDE_PATH = "docs/process/review-dossier-pack.md";
export const REVIEW_DOSSIER_FILE_NAME = "review-dossier.json";
export const REVIEW_DOSSIER_SUMMARY_FILE_NAME = "review-dossier.md";
export const DEFAULT_REVIEW_DOSSIER_PROVENANCE_LEDGER_PATH =
  DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH;

const COMPATIBILITY_REPORT_PATH = "artifacts/compatibility-matrix/report.json";
const PERFORMANCE_REPORT_PATH = "artifacts/performance-gates/report.json";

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

function ensureAllowedKeys(record, allowed, label) {
  const isAllowed = allowed instanceof Set
    ? (key) => allowed.has(key)
    : (key) => allowed.includes(key);
  const unexpected = Object.keys(record).filter((key) => !isAllowed(key));
  ensure(unexpected.length === 0, `${label} contains unexpected keys: ${unexpected.join(", ")}`);
}

function toPortablePath(value) {
  return value.split(path.sep).join("/");
}

function resolvePathFrom(baseDir, targetPath) {
  ensure(typeof targetPath === "string" && targetPath.trim().length > 0, "Path is required");
  return path.isAbsolute(targetPath)
    ? path.resolve(targetPath)
    : path.resolve(baseDir, targetPath);
}

function pathIsWithinRoot(rootPath, targetPath) {
  const relative = path.relative(rootPath, targetPath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function resolveWorkspaceOwnedPath(workspaceRoot, workspaceRelativePath) {
  ensure(
    typeof workspaceRelativePath === "string" && workspaceRelativePath.trim().length > 0,
    "Workspace-relative path is required"
  );

  const absolutePath = path.resolve(workspaceRoot, workspaceRelativePath);
  ensure(
    pathIsWithinRoot(workspaceRoot, absolutePath),
    `Refused to read ${workspaceRelativePath} because it escapes the configured workspace root.`
  );

  return {
    absolutePath,
    workspaceRelativePath: toPortablePath(path.relative(workspaceRoot, absolutePath))
  };
}

function gitValue(repoRoot, args, fallback = null) {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
  } catch {
    return fallback;
  }
}

function readJson(filePath) {
  return readSafeJson(filePath);
}

function summarizeDirectory(rootPath) {
  const inventory = inspectSafeTree(rootPath);
  return {
    file_count: inventory.files.length,
    total_size_bytes: inventory.totalBytes
  };
}

function copyFileToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const copiedFile = copySafeFile(sourcePath, outputDir, outputRelativePath);
  return {
    copied_output_relative_path: toPortablePath(outputRelativePath),
    copied_kind: "file",
    copied_size_bytes: copiedFile.sizeBytes,
    copied_file_count: 1,
    copied_sha256: copiedFile.sha256
  };
}

function copyDirectoryToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const absoluteOutputPath = path.join(outputDir, outputRelativePath);
  copySafeTree(sourcePath, outputDir, outputRelativePath);

  const summary = summarizeDirectory(absoluteOutputPath);
  return {
    copied_output_relative_path: toPortablePath(outputRelativePath),
    copied_kind: "directory",
    copied_size_bytes: summary.total_size_bytes,
    copied_file_count: summary.file_count,
    copied_sha256: null
  };
}

function copyPathToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const existingOutputPath = path.join(outputDir, outputRelativePath);
  if (fs.existsSync(existingOutputPath)) {
    const sourceStats = fs.lstatSync(sourcePath);
    const outputStats = fs.lstatSync(existingOutputPath);
    ensure(
      !sourceStats.isSymbolicLink() && !outputStats.isSymbolicLink(),
      `Managed overlapping copy must not contain a symlink: ${outputRelativePath}`
    );
    if (sourceStats.isFile() && outputStats.isFile()) {
      const sourceDigest = sha256File(sourcePath);
      const outputDigest = sha256File(existingOutputPath);
      ensure(
        sourceStats.size === outputStats.size && sourceDigest === outputDigest,
        `Managed overlapping file copy does not match its canonical source: ${outputRelativePath}`
      );
      return {
        copied_output_relative_path: toPortablePath(outputRelativePath),
        copied_kind: "file",
        copied_size_bytes: outputStats.size,
        copied_file_count: 1,
        copied_sha256: outputDigest
      };
    }
    ensure(
      sourceStats.isDirectory() && outputStats.isDirectory(),
      `Managed overlapping copy kind mismatch: ${outputRelativePath}`
    );
    const sourceInventory = inspectSafeTree(sourcePath).files.map((file) => ({
      path: file.relativePath,
      size: file.sizeBytes,
      sha256: sha256File(file.absolutePath)
    }));
    const outputInventory = inspectSafeTree(existingOutputPath).files.map((file) => ({
      path: file.relativePath,
      size: file.sizeBytes,
      sha256: sha256File(file.absolutePath)
    }));
    ensure(
      JSON.stringify(sourceInventory) === JSON.stringify(outputInventory),
      `Managed overlapping directory copy does not match its canonical source: ${outputRelativePath}`
    );
    return {
      copied_output_relative_path: toPortablePath(outputRelativePath),
      copied_kind: "directory",
      copied_size_bytes: outputInventory.reduce((sum, file) => sum + file.size, 0),
      copied_file_count: outputInventory.length,
      copied_sha256: null
    };
  }
  const stats = fs.statSync(sourcePath);
  if (stats.isDirectory()) {
    return copyDirectoryToOutput({
      sourcePath,
      outputDir,
      outputRelativePath
    });
  }

  ensure(stats.isFile(), `Managed path must be a file or directory: ${sourcePath}`);
  return copyFileToOutput({
    sourcePath,
    outputDir,
    outputRelativePath
  });
}

function copiedRecord({
  id,
  label,
  familyId = null,
  derivation,
  sourceWorkspaceRelativePath = null,
  notes = [],
  copied
}) {
  return {
    id,
    label,
    family_id: familyId,
    derivation,
    status: "copied",
    source_workspace_relative_path: sourceWorkspaceRelativePath,
    copied_output_relative_path: copied.copied_output_relative_path,
    copied_kind: copied.copied_kind,
    copied_size_bytes: copied.copied_size_bytes,
    copied_file_count: copied.copied_file_count,
    copied_sha256: copied.copied_sha256,
    missing_reason: null,
    notes
  };
}

function missingRecord({
  id,
  label,
  familyId = null,
  derivation,
  sourceWorkspaceRelativePath = null,
  missingReason,
  notes = []
}) {
  return {
    id,
    label,
    family_id: familyId,
    derivation,
    status: "missing",
    source_workspace_relative_path: sourceWorkspaceRelativePath,
    copied_output_relative_path: null,
    copied_kind: null,
    copied_size_bytes: null,
    copied_file_count: null,
    copied_sha256: null,
    missing_reason: missingReason,
    notes
  };
}

function notApplicableRecord({
  id,
  label,
  familyId = null,
  derivation,
  notes = []
}) {
  return {
    id,
    label,
    family_id: familyId,
    derivation,
    status: "not_applicable",
    source_workspace_relative_path: null,
    copied_output_relative_path: null,
    copied_kind: null,
    copied_size_bytes: null,
    copied_file_count: null,
    copied_sha256: null,
    missing_reason: null,
    notes
  };
}

function validateValidationReceipt(receipt) {
  ensure(isRecord(receipt), "Validation receipt must be a JSON object");
  ensure(
    receipt.format_version === VALIDATION_RECEIPT_FORMAT_VERSION,
    `Unsupported validation receipt format version: ${receipt.format_version ?? "unknown"}`
  );
  ensure(
    receipt.receipt_type === "validation-receipt",
    `Unsupported validation receipt type: ${receipt.receipt_type ?? "unknown"}`
  );
  ensure(isRecord(receipt.profile), "Validation receipt profile is required");
  ensure(
    typeof receipt.profile.id === "string" && receipt.profile.id.length > 0,
    "Validation receipt profile id is required"
  );
  ensureAllowedKeys(
    receipt,
    ["format_version", "receipt_type", "generated_at", "repo", "boundaries", "profile", "contract"],
    "Validation receipt"
  );
  ensureAllowedKeys(
    receipt.profile,
    [
      "id",
      "owner",
      "title",
      "scope",
      "commands",
      "evidence_paths",
      "owner_docs",
      "stop_and_ask",
      "environment_caveat_ids",
      "environment_caveats"
    ],
    "Validation receipt profile"
  );
}

function validateProvenanceLedger(ledger) {
  ensure(isRecord(ledger), "Fixture provenance ledger must be a JSON object");
  ensure(
    ledger.format_version === FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION,
    `Unsupported fixture provenance ledger format version: ${ledger.format_version ?? "unknown"}`
  );
  ensure(
    ledger.ledger_type === "fixture-provenance-ledger",
    `Unsupported fixture provenance ledger type: ${ledger.ledger_type ?? "unknown"}`
  );
  ensure(Array.isArray(ledger.families), "Fixture provenance ledger families are required");
  ensureAllowedKeys(
    ledger,
    ["format_version", "ledger_type", "generated_at", "repo", "boundaries", "contract", "families"],
    "Fixture provenance ledger"
  );
  const maintainedFamilies = new Map(
    FIXTURE_PROVENANCE_FAMILIES.map((family) => [family.id, new Set(family.artifactPaths)])
  );
  const seenFamilies = new Set();
  for (const family of ledger.families) {
    ensure(isRecord(family), "Fixture provenance family must be an object");
    ensure(maintainedFamilies.has(family.id), `Unknown fixture provenance family: ${family.id}`);
    ensure(!seenFamilies.has(family.id), `Duplicate fixture provenance family: ${family.id}`);
    seenFamilies.add(family.id);
    ensure(Array.isArray(family.artifacts), `Fixture provenance family ${family.id} artifacts are required`);
    const artifactPaths = family.artifacts.map((artifact) => artifact?.workspace_relative_path);
    ensure(
      new Set(artifactPaths).size === artifactPaths.length,
      `Fixture provenance family ${family.id} contains duplicate artifact paths`
    );
    for (const artifact of family.artifacts) {
      ensure(
        isRecord(artifact) &&
          maintainedFamilies.get(family.id).has(artifact.workspace_relative_path),
        `Fixture provenance family ${family.id} contains an unmaintained artifact path: ${artifact?.workspace_relative_path}`
      );
    }
    ensure(
      JSON.stringify([...artifactPaths].sort()) ===
        JSON.stringify([...maintainedFamilies.get(family.id)].sort()),
      `Fixture provenance family ${family.id} must declare its exact canonical artifact paths`
    );
  }
}

function normalizeValidationReceipt(receipt) {
  return {
    format_version: receipt.format_version,
    receipt_type: receipt.receipt_type,
    generated_at: typeof receipt.generated_at === "string" ? receipt.generated_at : null,
    repo: isRecord(receipt.repo)
      ? {
          branch: typeof receipt.repo.branch === "string" ? receipt.repo.branch : null,
          commit: typeof receipt.repo.commit === "string" ? receipt.repo.commit : null
        }
      : null,
    profile: {
      id: receipt.profile.id,
      owner: typeof receipt.profile.owner === "string" ? receipt.profile.owner : null,
      title: typeof receipt.profile.title === "string" ? receipt.profile.title : null,
      scope: typeof receipt.profile.scope === "string" ? receipt.profile.scope : null,
      commands: Array.isArray(receipt.profile.commands) ? receipt.profile.commands.filter((value) => typeof value === "string") : [],
      evidence_paths: Array.isArray(receipt.profile.evidence_paths) ? receipt.profile.evidence_paths.filter((value) => typeof value === "string") : [],
      owner_docs: Array.isArray(receipt.profile.owner_docs) ? receipt.profile.owner_docs.filter((value) => typeof value === "string") : [],
      stop_and_ask: Array.isArray(receipt.profile.stop_and_ask) ? receipt.profile.stop_and_ask.filter((value) => typeof value === "string") : [],
      environment_caveat_ids: Array.isArray(receipt.profile.environment_caveat_ids) ? receipt.profile.environment_caveat_ids.filter((value) => typeof value === "string") : [],
      environment_caveats: Array.isArray(receipt.profile.environment_caveats)
        ? receipt.profile.environment_caveats.map((entry) => ({
            id: typeof entry?.id === "string" ? entry.id : null,
            description: typeof entry?.description === "string" ? entry.description : null
          }))
        : []
    }
  };
}

function normalizeProvenanceLedger(ledger) {
  return {
    format_version: ledger.format_version,
    ledger_type: ledger.ledger_type,
    generated_at: typeof ledger.generated_at === "string" ? ledger.generated_at : null,
    families: ledger.families.map((family) => ({
      id: family.id,
      title: typeof family.title === "string" ? family.title : null,
      provenance_classification:
        typeof family.provenance_classification === "string"
          ? family.provenance_classification
          : null,
      owner_commands: Array.isArray(family.owner_commands)
        ? family.owner_commands.filter((value) => typeof value === "string")
        : [],
      canonical_docs: Array.isArray(family.canonical_docs)
        ? family.canonical_docs.filter((value) => typeof value === "string")
        : [],
      artifacts: family.artifacts.map((artifact) => ({
        workspace_relative_path: artifact.workspace_relative_path,
        available: artifact.available === true,
        kind: typeof artifact.kind === "string" ? artifact.kind : null,
        size_bytes: Number.isInteger(artifact.size_bytes) ? artifact.size_bytes : null,
        sha256: typeof artifact.sha256 === "string" ? artifact.sha256 : null
      }))
    }))
  };
}

function validateIssueKitManifest(manifest) {
  ensure(isRecord(manifest), "Issue kit manifest must be a JSON object");
  ensureAllowedKeys(
    manifest,
    [
      "format_version",
      "kit_kind",
      "public_safe_contract",
      "requested_repo_evidence_categories",
      "guidance",
      "outputs",
      "support_bundle",
      "repo_evidence",
      "managed_inventory"
    ],
    "Issue kit manifest"
  );
  ensure(
    manifest.format_version === ISSUE_KIT_FORMAT_VERSION,
    `Unsupported issue kit format version: ${manifest.format_version ?? "unknown"}`
  );
  ensure(
    manifest.kit_kind === "issue-reproduction-kit",
    `Unsupported issue kit kind: ${manifest.kit_kind ?? "unknown"}`
  );
  ensure(
    manifest.public_safe_contract === true,
    "Issue kit manifest must declare the public-safe contract"
  );
  ensure(
    Array.isArray(manifest.requested_repo_evidence_categories) &&
      manifest.requested_repo_evidence_categories.every((value) => typeof value === "string"),
    "Issue kit requested repo evidence categories must be an array of strings"
  );
  ensure(
    manifest.guidance === undefined ||
      (Array.isArray(manifest.guidance) && manifest.guidance.every((value) => typeof value === "string")),
    "Issue kit guidance must be an array of strings"
  );
  ensure(Array.isArray(manifest.repo_evidence), "Issue kit repo evidence must be an array");
  if (manifest.support_bundle !== undefined) {
    ensure(isRecord(manifest.support_bundle), "Issue kit support_bundle must be an object");
    ensureAllowedKeys(
      manifest.support_bundle,
      [
        "format_version", "copied_output_relative_path", "copied_size_bytes", "copied_sha256",
        "file_name", "app", "workspace", "settings", "diagnostics", "redactions"
      ],
      "Issue kit support_bundle"
    );
    for (const [field, keys] of [
      ["app", ["version", "platform", "arch", "updater"]],
      ["workspace", ["encrypted", "lock_enabled", "lock_session_locked", "total_projects", "active_projects", "total_tasks", "overdue_tasks"]],
      ["settings", ["total_settings", "included_settings", "redacted_keys"]]
    ]) {
      ensure(isRecord(manifest.support_bundle[field]), `Issue kit support_bundle.${field} must be an object`);
      ensureAllowedKeys(manifest.support_bundle[field], keys, `Issue kit support_bundle.${field}`);
    }
    ensure(isRecord(manifest.support_bundle.app.updater), "Issue kit support_bundle.app.updater must be an object");
    ensureAllowedKeys(
      manifest.support_bundle.app.updater,
      ["enabled", "current_version", "platform", "disabled_reason"],
      "Issue kit support_bundle.app.updater"
    );
    ensure(
      Array.isArray(manifest.support_bundle.diagnostics) &&
        manifest.support_bundle.diagnostics.every((entry) => isRecord(entry)),
      "Issue kit support_bundle diagnostics must be objects"
    );
    for (const diagnostic of manifest.support_bundle.diagnostics) {
      ensureAllowedKeys(diagnostic, ["source", "level", "code", "message"], "Issue kit diagnostic");
    }
    ensure(
      Array.isArray(manifest.support_bundle.redactions) &&
        manifest.support_bundle.redactions.every((value) => typeof value === "string"),
      "Issue kit support_bundle redactions must be strings"
    );
  }
  ensure(Array.isArray(manifest.managed_inventory), "Issue kit managed inventory is required");
  const allowedPaths = new Set([
    "issue-summary.md",
    "evidence/support-bundle/support-bundle.json",
    "evidence/release-publish/release-evidence-ledger.json",
    "evidence/artifacts/transfer-fixtures/catalog.json",
    "evidence/artifacts/performance-gates/report.json",
    "evidence/artifacts/compatibility-matrix/report.json"
  ]);
  for (const entry of manifest.managed_inventory) {
    ensure(
      allowedPaths.has(entry?.output_relative_path),
      `Issue kit inventory contains an unexpected path: ${entry?.output_relative_path}`
    );
  }
  const inventoryByPath = new Map(
    manifest.managed_inventory.map((entry) => [entry.output_relative_path, entry])
  );
  const semanticPaths = new Set([
    "issue-summary.md",
    "evidence/support-bundle/support-bundle.json"
  ]);
  for (const record of manifest.repo_evidence) {
    ensure(isRecord(record), "Issue kit repo evidence entry must be an object");
    ensureAllowedKeys(
      record,
      [
        "id", "category", "label", "workspace_relative_path", "support_bundle_key",
        "support_bundle", "status", "copied_output_relative_path", "copied_size_bytes",
        "copied_sha256", "missing_reason", "notes"
      ],
      "Issue kit repo evidence entry"
    );
    ensure(
      typeof record.id === "string" && typeof record.status === "string",
      "Issue kit repo evidence entries require string id and status"
    );
    ensure(
      record.notes === undefined ||
        (Array.isArray(record.notes) && record.notes.every((value) => typeof value === "string")),
      `Issue kit repo evidence notes must be strings: ${record.id}`
    );
    if (record.support_bundle !== undefined) {
      ensure(isRecord(record.support_bundle), `Issue kit repo evidence support bundle must be an object: ${record.id}`);
      ensureAllowedKeys(
        record.support_bundle,
        [
          "listed", "advertised_available", "workspace_relative_path",
          "unexpected_workspace_relative_path", "size_bytes", "sha256", "facts"
        ],
        `Issue kit repo evidence support bundle ${record.id}`
      );
      ensure(Array.isArray(record.support_bundle.facts), `Issue kit repo evidence facts must be an array: ${record.id}`);
      for (const fact of record.support_bundle.facts) {
        ensure(isRecord(fact), `Issue kit repo evidence fact must be an object: ${record.id}`);
        ensureAllowedKeys(fact, ["key", "value"], `Issue kit repo evidence fact ${record.id}`);
        ensure(typeof fact.key === "string" && typeof fact.value === "string", `Issue kit repo evidence fact must contain strings: ${record.id}`);
      }
    }
    if (record.status !== "copied") {
      continue;
    }
    ensure(
      typeof record.copied_output_relative_path === "string" &&
        Number.isInteger(record.copied_size_bytes) &&
        /^[a-f0-9]{64}$/.test(record.copied_sha256 ?? ""),
      `Issue kit copied record is missing inventory proof: ${record.id}`
    );
    semanticPaths.add(record.copied_output_relative_path);
    const inventory = inventoryByPath.get(record.copied_output_relative_path);
    ensure(
      inventory?.size_bytes === record.copied_size_bytes &&
        inventory?.sha256 === record.copied_sha256,
      `Issue kit copied record does not match managed inventory: ${record.id}`
    );
  }
  ensure(
    JSON.stringify([...inventoryByPath.keys()].sort()) ===
      JSON.stringify([...semanticPaths].sort()),
    "Issue kit managed inventory does not exactly match manifest semantics"
  );
}

function validateReleaseWitnessManifest(manifest) {
  ensure(isRecord(manifest), "Release witness manifest must be a JSON object");
  ensureAllowedKeys(
    manifest,
    [
      "format_version",
      "status",
      "release_tag",
      "release_scope",
      "repo",
      "public_safe",
      "sign_updater",
      "release_notes",
      "workflow_context",
      "local_evidence",
      "copied_local_evidence_count",
      "missing_local_evidence_count",
      "not_applicable_local_evidence_count",
      "external_evidence",
      "managed_inventory",
      "copied_external_evidence_count",
      "not_provided_external_evidence_count",
      "local_publish_inventory",
      "publish_manifest_delta",
      "updater_provenance",
      "boundary_regression",
      "optional_github_release_state"
    ],
    "Release witness manifest"
  );
  ensure(
    manifest.format_version === RELEASE_WITNESS_FORMAT_VERSION,
    `Unsupported release witness format version: ${manifest.format_version ?? "unknown"}`
  );
  ensure(
    manifest.public_safe === true,
    "Release witness manifest must declare the public-safe contract"
  );
  ensure(
    typeof manifest.status === "string" &&
      typeof manifest.release_tag === "string" &&
      manifest.release_tag.length > 0,
    "Release witness status and release_tag must be nonempty strings"
  );
  ensure(
    manifest.release_scope === undefined ||
      manifest.release_scope === "all" ||
      manifest.release_scope === "windows-linux",
    "Release witness release_scope must be all or windows-linux"
  );
  ensure(
    manifest.repo === undefined || manifest.repo === null || typeof manifest.repo === "string",
    "Release witness repo must be a string or null"
  );
  ensure(
    manifest.sign_updater === undefined || typeof manifest.sign_updater === "boolean",
    "Release witness sign_updater must be a boolean"
  );
  if (manifest.release_notes !== undefined) {
    ensure(isRecord(manifest.release_notes), "Release witness release_notes must be an object");
    ensureAllowedKeys(manifest.release_notes, ["present", "text", "sha256"], "Release witness release_notes");
    ensure(
      typeof manifest.release_notes.present === "boolean" &&
        typeof manifest.release_notes.text === "string" &&
        (manifest.release_notes.sha256 === null || /^[a-f0-9]{64}$/.test(manifest.release_notes.sha256)),
      "Release witness release_notes fields are invalid"
    );
  }
  if (manifest.workflow_context !== undefined) {
    ensure(isRecord(manifest.workflow_context), "Release witness workflow_context must be an object");
    ensureAllowedKeys(
      manifest.workflow_context,
      ["workflow_name", "workflow_run_id", "workflow_run_url", "workflow_sha"],
      "Release witness workflow_context"
    );
    const workflowSha = manifest.workflow_context.workflow_sha;
    ensure(
      workflowSha === undefined || workflowSha === null ||
        (typeof workflowSha === "string" && workflowSha.length === 40 && /^[a-f0-9]+$/.test(workflowSha)),
      "Release witness workflow_sha must be a 40-character lowercase hexadecimal commit SHA or null"
    );
  }
  ensure(Array.isArray(manifest.managed_inventory), "Release witness managed inventory is required");
  for (const entry of manifest.managed_inventory) {
    ensure(
      typeof entry?.output_relative_path === "string" &&
        /^(?:evidence\/(?:release-publish\/(?:release-evidence-ledger|release-index|latest)\.json|release-downloads\/[a-z0-9-]+\/release-manifest\.json|release-boundary\/release-boundary-regressions\.json|github-release\/github-release-snapshot\.json))$/.test(
          entry.output_relative_path
        ),
      `Release witness inventory contains an unexpected path: ${entry?.output_relative_path}`
    );
  }
  ensure(Array.isArray(manifest.local_evidence), "Release witness local evidence is required");
  ensure(Array.isArray(manifest.external_evidence), "Release witness external evidence is required");
  for (const [collectionName, records] of [
    ["local_evidence", manifest.local_evidence],
    ["external_evidence", manifest.external_evidence]
  ]) {
    for (const record of records) {
      ensure(isRecord(record), `Release witness ${collectionName} entry must be an object`);
      ensureAllowedKeys(
        record,
        [
          "id", "label", "kind", "derivation", "workspace_relative_path", "status",
          "copied_output_relative_path", "copied_size_bytes", "copied_sha256",
          "missing_reason", "notes"
        ],
        `Release witness ${collectionName} entry`
      );
      ensure(
        typeof record.id === "string" &&
          typeof record.status === "string" &&
          Array.isArray(record.notes) &&
          record.notes.every((value) => typeof value === "string"),
        `Release witness ${collectionName} entry has invalid scalar fields`
      );
    }
  }
  if (manifest.local_publish_inventory !== undefined) {
    ensure(isRecord(manifest.local_publish_inventory), "Release witness local_publish_inventory must be an object");
    ensureAllowedKeys(
      manifest.local_publish_inventory,
      ["derivation", "source_workspace_relative_root", "file_count", "files"],
      "Release witness local_publish_inventory"
    );
    ensure(
      Number.isInteger(manifest.local_publish_inventory.file_count) &&
        Array.isArray(manifest.local_publish_inventory.files) &&
        manifest.local_publish_inventory.file_count === manifest.local_publish_inventory.files.length,
      "Release witness local publish inventory count is invalid"
    );
    for (const file of manifest.local_publish_inventory.files) {
      ensure(isRecord(file), "Release witness local publish inventory file must be an object");
      ensureAllowedKeys(
        file,
        ["file_name", "workspace_relative_path", "size_bytes", "sha256"],
        "Release witness local publish inventory file"
      );
      ensure(
        typeof file.file_name === "string" &&
          typeof file.workspace_relative_path === "string" &&
          Number.isInteger(file.size_bytes) &&
          /^[a-f0-9]{64}$/.test(file.sha256),
        "Release witness local publish inventory file proof is invalid"
      );
    }
  }
  if (manifest.publish_manifest_delta !== undefined) {
    ensure(isRecord(manifest.publish_manifest_delta), "Release witness publish_manifest_delta must be an object");
    ensureAllowedKeys(
      manifest.publish_manifest_delta,
      ["derivation", "release_index_vs_staged_manifests", "publish_directory_vs_manifest_inventory"],
      "Release witness publish_manifest_delta"
    );
  }
  if (manifest.boundary_regression !== undefined) {
    ensure(isRecord(manifest.boundary_regression), "Release witness boundary_regression must be an object");
    ensureAllowedKeys(
      manifest.boundary_regression,
      ["derivation", "status", "checked_files", "checks"],
      "Release witness boundary_regression"
    );
    ensure(
      Array.isArray(manifest.boundary_regression.checked_files) &&
        manifest.boundary_regression.checked_files.every((value) => typeof value === "string") &&
        Array.isArray(manifest.boundary_regression.checks),
      "Release witness boundary_regression arrays are invalid"
    );
    for (const check of manifest.boundary_regression.checks) {
      ensure(isRecord(check), "Release witness boundary check must be an object");
      ensureAllowedKeys(check, ["id", "status", "detail", "message"], "Release witness boundary check");
    }
  }
  const copiedRecords = [...manifest.local_evidence, ...manifest.external_evidence].filter(
    (record) => record.status === "copied"
  );
  ensure(
    manifest.copied_local_evidence_count ===
      manifest.local_evidence.filter((record) => record.status === "copied").length,
    "Release witness copied local evidence count does not match records"
  );
  ensure(
    manifest.missing_local_evidence_count ===
      manifest.local_evidence.filter((record) => record.status === "missing").length,
    "Release witness missing local evidence count does not match records"
  );
  ensure(
    manifest.not_applicable_local_evidence_count ===
      manifest.local_evidence.filter((record) => record.status === "not_applicable").length,
    "Release witness not-applicable local evidence count does not match records"
  );
  ensure(
    manifest.copied_external_evidence_count ===
      manifest.external_evidence.filter((record) => record.status === "copied").length,
    "Release witness copied external evidence count does not match records"
  );
  ensure(
    manifest.not_provided_external_evidence_count ===
      manifest.external_evidence.filter((record) => record.status === "not_provided").length,
    "Release witness not-provided external evidence count does not match records"
  );
  const inventoryByPath = new Map(
    manifest.managed_inventory.map((entry) => [entry.output_relative_path, entry])
  );
  ensure(
    inventoryByPath.size === copiedRecords.length,
    "Release witness managed inventory count does not match copied records"
  );
  for (const record of copiedRecords) {
    const inventory = inventoryByPath.get(record.copied_output_relative_path);
    ensure(
      inventory?.size_bytes === record.copied_size_bytes &&
        inventory?.sha256 === record.copied_sha256,
      `Release witness copied record does not match managed inventory: ${record.id}`
    );
  }
}

function validateRecoveryIncidentSummary(summary) {
  ensure(isRecord(summary), "Recovery incident summary must be a JSON object");
  ensureAllowedKeys(
    summary,
    ["format_version", "source", "classifications", "incident_count", "incidents"],
    "Recovery incident summary"
  );
  ensure(
    summary.format_version === RECOVERY_INCIDENT_FIXTURE_PACK_FORMAT_VERSION,
    `Unsupported recovery incident summary format version: ${summary.format_version ?? "unknown"}`
  );
  ensure(Array.isArray(summary.incidents), "Recovery incident summary must include incidents");
  const requiredClassifications = new Set([
    "recoverable",
    "blocked",
    "manual_intervention_required"
  ]);
  const incidentIds = new Set();
  for (const incident of summary.incidents) {
    ensure(
      typeof incident?.scenario_id === "string" &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(incident.scenario_id),
      `Recovery incident contains an invalid scenario id: ${incident?.scenario_id}`
    );
    ensure(!incidentIds.has(incident.scenario_id), `Duplicate recovery incident id: ${incident.scenario_id}`);
    incidentIds.add(incident.scenario_id);
    ensure(
      requiredClassifications.has(incident.classification),
      `Recovery incident contains an invalid classification: ${incident.classification}`
    );
    ensure(
      incident.incident_relative_path === `incidents/${incident.scenario_id}.json`,
      `Recovery incident inventory contains an unexpected path: ${incident?.incident_relative_path}`
    );
  }
  ensure(summary.incident_count === summary.incidents.length, "Recovery incident count does not match incidents");
  ensure(Array.isArray(summary.classifications), "Recovery incident classifications must be an array");
  ensure(
    summary.classifications.length === requiredClassifications.size &&
      new Set(summary.classifications.map((entry) => entry?.classification)).size ===
        requiredClassifications.size &&
      summary.classifications.every((entry) => requiredClassifications.has(entry?.classification)),
    "Recovery incident classifications must contain exactly recoverable, blocked, and manual_intervention_required"
  );
  const classifiedIds = new Set();
  let classifiedCount = 0;
  for (const classification of summary.classifications) {
    ensure(Array.isArray(classification.incidents), `Recovery classification incidents are required: ${classification.classification}`);
    ensure(
      classification.incident_count === classification.incidents?.length,
      `Recovery classification count mismatch: ${classification.classification}`
    );
    classifiedCount += classification.incident_count;
    for (const reference of classification.incidents) {
      ensure(
        summary.incidents.some(
          (incident) =>
            incident.scenario_id === reference.scenario_id &&
            incident.incident_relative_path === reference.incident_relative_path &&
            incident.classification === classification.classification
        ),
        `Recovery classification references an unknown incident: ${reference.scenario_id}`
      );
      ensure(!classifiedIds.has(reference.scenario_id), `Recovery incident classified twice: ${reference.scenario_id}`);
      classifiedIds.add(reference.scenario_id);
    }
  }
  ensure(classifiedCount === summary.incidents.length, "Recovery classifications do not cover every incident");
}

function normalizeRecoveryIncidentPayload(payload, inventoryEntry) {
  ensure(isRecord(payload), `Recovery incident ${inventoryEntry.scenario_id} must be an object`);
  ensureAllowedKeys(
    payload,
    [
      "format_version",
      "scenario_id",
      "title",
      "classification",
      "source_report_path",
      "scenario_root",
      "details",
      "steps"
    ],
    `Recovery incident ${inventoryEntry.scenario_id}`
  );
  ensure(
    payload.format_version === RECOVERY_INCIDENT_FIXTURE_PACK_FORMAT_VERSION,
    `Recovery incident ${inventoryEntry.scenario_id} has an unsupported format version`
  );
  ensure(
    payload.scenario_id === inventoryEntry.scenario_id &&
      payload.classification === inventoryEntry.classification &&
      payload.title === inventoryEntry.title,
    `Recovery incident content does not match summary inventory: ${inventoryEntry.scenario_id}`
  );
  ensure(
    Array.isArray(payload.details) && payload.details.every((detail) => typeof detail === "string"),
    `Recovery incident ${inventoryEntry.scenario_id} details must be strings`
  );
  ensure(Array.isArray(payload.steps), `Recovery incident ${inventoryEntry.scenario_id} must include steps`);
  const stepIds = new Set();
  const steps = payload.steps.map((step) => {
    ensure(
      isRecord(step) &&
        typeof step.id === "string" &&
        /^[a-z0-9]+(?:(?:-|_)[a-z0-9]+)*$/.test(step.id) &&
        typeof step.status === "string",
      `Recovery incident ${inventoryEntry.scenario_id} contains an invalid step`
    );
    ensureAllowedKeys(
      step,
      ["id", "status", "details", "artifact"],
      `Recovery incident ${inventoryEntry.scenario_id} step ${step.id}`
    );
    ensure(
      Array.isArray(step.details) && step.details.every((detail) => typeof detail === "string"),
      `Recovery incident ${inventoryEntry.scenario_id} step ${step.id} details must be strings`
    );
    if (step.artifact !== null) {
      ensure(isRecord(step.artifact), `Recovery incident ${inventoryEntry.scenario_id} step ${step.id} artifact must be an object or null`);
      ensureAllowedKeys(
        step.artifact,
        ["workspace_relative_path", "size_bytes", "sha256", "missing_after_step", "missing_reason"],
        `Recovery incident ${inventoryEntry.scenario_id} step ${step.id} artifact`
      );
      ensure(
        typeof step.artifact.workspace_relative_path === "string" &&
          step.artifact.workspace_relative_path.length > 0,
        `Recovery incident ${inventoryEntry.scenario_id} step ${step.id} artifact path must be a string`
      );
      if (step.artifact.missing_after_step === true) {
        ensure(
          typeof step.artifact.missing_reason === "string" &&
            step.artifact.size_bytes === undefined &&
            step.artifact.sha256 === undefined,
          `Recovery incident ${inventoryEntry.scenario_id} step ${step.id} missing artifact proof is invalid`
        );
      } else {
        ensure(
          step.artifact.missing_after_step === undefined &&
            step.artifact.missing_reason === undefined &&
            Number.isInteger(step.artifact.size_bytes) &&
            step.artifact.size_bytes >= 0 &&
            /^[a-f0-9]{64}$/.test(step.artifact.sha256),
          `Recovery incident ${inventoryEntry.scenario_id} step ${step.id} artifact proof is invalid`
        );
      }
    }
    ensure(!stepIds.has(step.id), `Recovery incident ${inventoryEntry.scenario_id} contains duplicate step ${step.id}`);
    stepIds.add(step.id);
    return cloneApprovedJson(
      step,
      RECOVERY_APPROVED_KEYS,
      `Recovery incident ${inventoryEntry.scenario_id} step ${step.id}`
    );
  });
  return {
    ...cloneApprovedJson(
      payload,
      RECOVERY_APPROVED_KEYS,
      `Recovery incident ${inventoryEntry.scenario_id}`
    ),
    steps
  };
}

function validateManagedPackInventory({
  sourceRoot,
  manifestFileName,
  inventory,
  label
}) {
  const inspected = inspectSafeTree(sourceRoot);
  const expected = new Map();
  for (const entry of inventory) {
    ensure(isRecord(entry), `${label} inventory entry must be an object`);
    ensure(
      typeof entry.output_relative_path === "string" &&
        entry.output_relative_path.length > 0,
      `${label} inventory path is required`
    );
    const absolutePath = path.resolve(inspected.rootPath, entry.output_relative_path);
    ensure(
      canonicalPathIsWithinRoot(inspected.rootPath, absolutePath) &&
        absolutePath !== inspected.rootPath,
      `${label} inventory path escapes its root: ${entry.output_relative_path}`
    );
    const portablePath = toPortablePath(path.relative(inspected.rootPath, absolutePath));
    ensure(!expected.has(portablePath), `${label} inventory contains duplicate ${portablePath}`);
    ensure(Number.isInteger(entry.size_bytes), `${label} inventory size is required for ${portablePath}`);
    ensure(/^[a-f0-9]{64}$/.test(entry.sha256 ?? ""), `${label} inventory digest is required for ${portablePath}`);
    expected.set(portablePath, entry);
  }

  const actual = new Map(
    inspected.files.map((file) => [toPortablePath(file.relativePath), file])
  );
  const allowed = new Set([manifestFileName, ...expected.keys()]);
  const extras = [...actual.keys()].filter((relativePath) => !allowed.has(relativePath));
  const missing = [...allowed].filter((relativePath) => !actual.has(relativePath));
  ensure(extras.length === 0, `${label} contains unexpected extras: ${extras.join(", ")}`);
  ensure(missing.length === 0, `${label} is missing managed files: ${missing.join(", ")}`);
  for (const [relativePath, entry] of expected) {
    const file = actual.get(relativePath);
    ensure(file.sizeBytes === entry.size_bytes, `${label} size mismatch: ${relativePath}`);
    ensure(sha256File(file.absolutePath) === entry.sha256, `${label} digest mismatch: ${relativePath}`);
  }
  return inspected.files;
}

function copyVerifiedPack({
  outputDir,
  outputBaseRelativePath,
  files,
  normalizedJsonByRelativePath = new Map()
}) {
  const copied = [];
  for (const file of files) {
    const portableRelativePath = toPortablePath(file.relativePath);
    if (normalizedJsonByRelativePath.has(portableRelativePath)) {
      const outputPath = path.join(outputDir, outputBaseRelativePath, file.relativePath);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(
        outputPath,
        `${JSON.stringify(normalizedJsonByRelativePath.get(portableRelativePath), null, 2)}\n`,
        { flag: "wx" }
      );
      copied.push({
        copied_output_relative_path: toPortablePath(
          path.join(outputBaseRelativePath, file.relativePath)
        ),
        copied_kind: "file",
        copied_size_bytes: fs.lstatSync(outputPath).size,
        copied_file_count: 1,
        copied_sha256: sha256File(outputPath)
      });
      continue;
    }
    copied.push(
      copyFileToOutput({
        sourcePath: file.absolutePath,
        outputDir,
        outputRelativePath: path.join(outputBaseRelativePath, file.relativePath)
      })
    );
  }
  return copied;
}

const ISSUE_MANIFEST_APPROVED_KEYS = new Set([
  "format_version", "kit_kind", "public_safe_contract", "requested_repo_evidence_categories",
  "guidance", "outputs", "issue_summary", "support_bundle_copy", "support_bundle",
  "repo_evidence", "managed_inventory", "copied_output_relative_path", "copied_size_bytes",
  "copied_sha256", "file_name", "app", "version", "platform", "arch", "updater",
  "enabled", "current_version", "disabled_reason", "workspace", "encrypted", "lock_enabled",
  "lock_session_locked", "total_projects", "active_projects", "total_tasks", "overdue_tasks",
  "settings", "total_settings", "included_settings", "redacted_keys", "diagnostics",
  "redactions", "source", "level", "code", "message", "id", "category", "label",
  "workspace_relative_path", "support_bundle_key", "listed", "advertised_available",
  "unexpected_workspace_relative_path", "size_bytes", "sha256", "facts", "key", "value",
  "status", "missing_reason", "notes", "output_relative_path"
]);

const RELEASE_WITNESS_APPROVED_KEYS = new Set([
  "format_version", "status", "release_tag", "repo", "public_safe", "sign_updater",
  "release_notes", "present", "text", "sha256", "workflow_context", "workflow_name",
  "workflow_run_id", "workflow_run_url", "local_evidence", "external_evidence",
  "copied_local_evidence_count", "missing_local_evidence_count",
  "not_applicable_local_evidence_count", "copied_external_evidence_count",
  "not_provided_external_evidence_count", "managed_inventory", "id", "label", "kind",
  "derivation", "workspace_relative_path", "copied_output_relative_path", "copied_size_bytes",
  "copied_sha256", "missing_reason", "notes", "output_relative_path", "size_bytes",
  "local_publish_inventory", "source_workspace_relative_root", "file_count", "files",
  "file_name", "publish_manifest_delta", "release_index_vs_staged_manifests",
  "publish_directory_vs_manifest_inventory", "staged_variant_count",
  "release_index_variant_count", "missing_variants", "unexpected_variants",
  "variant_field_mismatches", "missing_artifacts", "unexpected_artifacts",
  "artifact_field_mismatches", "duplicate_staged_variants", "duplicate_release_index_variants",
  "duplicate_staged_artifacts", "duplicate_release_index_artifacts", "variant", "field",
  "staged_value", "release_index_value", "staged_file_name", "manifest_source",
  "release_index_tag_matches_ledger",
  "expected_file_count", "actual_file_count", "missing_expected_files", "unexpected_publish_files",
  "size_mismatches", "sha256_mismatches", "expected_size_bytes", "actual_size_bytes",
  "expected_sha256", "actual_sha256", "ledger_upload_candidate_mismatches",
  "updater_provenance", "expected_version", "notes_present_in_latest_json",
  "version",
  "notes_match_release_evidence", "latest_pub_date", "missing_targets_in_latest_json",
  "unexpected_targets_in_latest_json", "targets", "target", "subject_staged_file_name",
  "subject_kind", "subject_sha256", "subject_size_bytes", "signature_staged_file_name",
  "signature_sha256", "signature_size_bytes", "latest_json_present", "latest_json_url",
  "latest_json_asset_file_name", "asset_file_name_matches_subject",
  "url_matches_expected_download_url", "signature_file_present",
  "signature_matches_signature_file", "boundary_regression", "checked_files", "checks",
  "detail", "message", "checkedFiles", "workflowPath", "scriptReferences",
  "defaultCapabilityIdentifier", "permissions", "configuredCapabilities",
  "frontendPluginPackages", "cargoPluginPackages", "runtimePluginMarkers",
  "cargoPackageName", "configuredMainBinary", "auxiliaryBinaries",
  "updaterEnabledVariants", "updaterDisabledVariants", "invocationChecks", "stepCount",
  "workflowSensitiveSteps", "apple", "updater", "releasePublish", "scenarios",
  "updaterBuildEnvKeys", "appleSensitiveEnvKeys", "appleWorkflowEnvKeys",
  "npmPluginsChecked", "cargoPluginsChecked", "forbiddenRuntimePluginMarkers",
  "productionDirectives", "developmentConnectSources",
  "optional_github_release_state", "provided", "release", "tag_name", "name", "draft",
  "prerelease", "html_url", "created_at", "published_at", "asset_count", "assets",
  "content_type", "browser_download_url", "download_count", "updated_at",
  "asset_delta_vs_local_publish", "tag_name_matches_release_tag", "missing_in_github_release",
  "unexpected_github_release_assets", "github_release_size_bytes", "local_size_bytes",
  "github_release_sha256", "local_sha256", "assets_without_snapshot_digest",
  "duplicate_asset_names"
]);

const RECOVERY_APPROVED_KEYS = new Set([
  "format_version", "source", "recovery_drill_root", "recovery_drill_report_path",
  "recovery_drill_report_sha256", "compatibility_report", "classifications",
  "classification", "incident_count", "incidents", "scenario_id", "incident_relative_path",
  "title", "size_bytes", "sha256", "source_report_path", "scenario_root", "details", "steps",
  "id", "status", "artifact", "workspace_relative_path", "missing_after_step", "missing_reason"
]);

function cloneApprovedJson(value, approvedKeys, label) {
  if (Array.isArray(value)) {
    return value.map((entry, index) =>
      cloneApprovedJson(entry, approvedKeys, `${label}[${index}]`)
    );
  }
  if (!isRecord(value)) {
    return value;
  }
  ensureAllowedKeys(value, approvedKeys, label);
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      cloneApprovedJson(entry, approvedKeys, `${label}.${key}`)
    ])
  );
}

function normalizeIssueKitManifest(manifest) {
  return cloneApprovedJson(manifest, ISSUE_MANIFEST_APPROVED_KEYS, "Issue kit manifest");
}

function normalizeReleaseWitnessManifest(manifest) {
  const { release_scope: releaseScope, ...witness } = manifest;
  const { workflow_sha: workflowSha, ...workflowContext } = witness.workflow_context ?? {};
  const normalized = cloneApprovedJson(
    workflowSha === undefined ? witness : { ...witness, workflow_context: workflowContext },
    RELEASE_WITNESS_APPROVED_KEYS,
    "Release witness manifest"
  );
  if (releaseScope !== undefined) {
    normalized.release_scope = releaseScope;
  }
  if (workflowSha !== undefined) {
    normalized.workflow_context.workflow_sha = workflowSha;
  }
  return normalized;
}

function copyInputFileRecord({
  id,
  label,
  derivation,
  sourcePath,
  outputDir,
  outputRelativePath,
  validator,
  notes = [],
  normalizer = (value) => value
}) {
  ensure(fs.existsSync(sourcePath), `${label} is missing: ${path.basename(sourcePath)}`);
  const manifest = readJson(sourcePath);
  validator(manifest);
  const normalizedManifest = normalizer(manifest);
  const outputPath = path.join(outputDir, outputRelativePath);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(normalizedManifest, null, 2)}\n`, { flag: "wx" });
  const copied = {
    copied_output_relative_path: toPortablePath(outputRelativePath),
    copied_kind: "file",
    copied_size_bytes: fs.lstatSync(outputPath).size,
    copied_file_count: 1,
    copied_sha256: sha256File(outputPath)
  };

  return {
    record: copiedRecord({
      id,
      label,
      derivation,
      notes,
      copied
    }),
    manifest: normalizedManifest
  };
}

function copyWorkspaceFileRecord({
  repoRoot,
  outputDir,
  id,
  label,
  familyId = null,
  workspaceRelativePath,
  notes = []
}) {
  const resolved = resolveWorkspaceOwnedPath(repoRoot, workspaceRelativePath);
  assertNoSymlinkComponents(resolved.absolutePath, { allowMissing: true });
  if (!fs.existsSync(resolved.absolutePath)) {
    return missingRecord({
      id,
      label,
      familyId,
      derivation: "workspace-generated",
      sourceWorkspaceRelativePath: resolved.workspaceRelativePath,
      missingReason:
        `Expected repo-owned evidence is absent from the current checkout: ${resolved.workspaceRelativePath}.`,
      notes
    });
  }

  const copied = copyPathToOutput({
    sourcePath: resolved.absolutePath,
    outputDir,
    outputRelativePath: path.join("evidence", resolved.workspaceRelativePath)
  });

  return copiedRecord({
    id,
    label,
    familyId,
    derivation: "workspace-generated",
    sourceWorkspaceRelativePath: resolved.workspaceRelativePath,
    notes,
    copied
  });
}

function copyIssueKitDirectory({ repoRoot, outputDir, issueKitDir }) {
  const absoluteIssueKitDir = resolvePathFrom(repoRoot, issueKitDir);
  ensure(
    fs.existsSync(absoluteIssueKitDir) && fs.statSync(absoluteIssueKitDir).isDirectory(),
    `Issue kit directory is missing: ${issueKitDir}`
  );

  const manifestPath = path.join(absoluteIssueKitDir, ISSUE_KIT_FILE_NAME);
  ensure(fs.existsSync(manifestPath), `Issue kit manifest is missing: ${ISSUE_KIT_FILE_NAME}`);
  const manifest = readJson(manifestPath);
  validateIssueKitManifest(manifest);

  const verifiedFiles = validateManagedPackInventory({
    sourceRoot: absoluteIssueKitDir,
    manifestFileName: ISSUE_KIT_FILE_NAME,
    inventory: manifest.managed_inventory,
    label: "Issue kit"
  });
  const copiedPaths = copyVerifiedPack({
    sourceRoot: absoluteIssueKitDir,
    outputDir,
    outputBaseRelativePath: path.join("evidence", "issue-kit"),
    files: verifiedFiles,
    normalizedJsonByRelativePath: new Map([
      [ISSUE_KIT_FILE_NAME, normalizeIssueKitManifest(manifest)]
    ])
  });

  return {
    record: copiedRecord({
      id: "issue_kit",
      label: "Issue reproduction kit",
      derivation: "copied-input",
      notes: [
        `Requested repo evidence categories: ${manifest.requested_repo_evidence_categories.join(", ") || "none"}.`,
        `Issue kit manifest currently reports ${manifest.repo_evidence.filter((record) => record.status === "copied").length} copied repo evidence record(s).`,
        `Issue kit manifest currently reports ${manifest.repo_evidence.filter((record) => record.status === "missing").length} missing repo evidence record(s).`
      ],
      copied: {
        copied_output_relative_path: "evidence/issue-kit",
        copied_kind: "directory",
        copied_size_bytes: copiedPaths.reduce((sum, entry) => sum + entry.copied_size_bytes, 0),
        copied_file_count: copiedPaths.reduce((sum, entry) => sum + entry.copied_file_count, 0),
        copied_sha256: null
      }
    }),
    manifest
  };
}

function copyReleaseWitnessDirectory({ repoRoot, outputDir, releaseWitnessDir }) {
  if (!releaseWitnessDir) {
    return notApplicableRecord({
      id: "release_witness",
      label: "Release witness pack",
      derivation: "optional-input",
      notes: ["Release-surface evidence was not requested for this dossier."]
    });
  }

  const absoluteReleaseWitnessDir = resolvePathFrom(repoRoot, releaseWitnessDir);
  ensure(
    fs.existsSync(absoluteReleaseWitnessDir) && fs.statSync(absoluteReleaseWitnessDir).isDirectory(),
    `Release witness directory is missing: ${releaseWitnessDir}`
  );

  const manifestPath = path.join(absoluteReleaseWitnessDir, RELEASE_WITNESS_FILE_NAME);
  ensure(
    fs.existsSync(manifestPath),
    `Release witness manifest is missing: ${RELEASE_WITNESS_FILE_NAME}`
  );
  const manifest = readJson(manifestPath);
  validateReleaseWitnessManifest(manifest);

  const verifiedFiles = validateManagedPackInventory({
    sourceRoot: absoluteReleaseWitnessDir,
    manifestFileName: RELEASE_WITNESS_FILE_NAME,
    inventory: manifest.managed_inventory,
    label: "Release witness"
  });
  const copiedPaths = copyVerifiedPack({
    sourceRoot: absoluteReleaseWitnessDir,
    outputDir,
    outputBaseRelativePath: path.join("evidence", "release-witness"),
    files: verifiedFiles,
    normalizedJsonByRelativePath: new Map([
      [RELEASE_WITNESS_FILE_NAME, normalizeReleaseWitnessManifest(manifest)]
    ])
  });

  return copiedRecord({
    id: "release_witness",
    label: "Release witness pack",
    derivation: "optional-input",
    notes: [
      `Release witness status: ${manifest.status ?? "unknown"}.`,
      `Copied local evidence count: ${manifest.copied_local_evidence_count ?? 0}.`,
      `Missing local evidence count: ${manifest.missing_local_evidence_count ?? 0}.`
    ],
    copied: {
      copied_output_relative_path: "evidence/release-witness",
      copied_kind: "directory",
      copied_size_bytes: copiedPaths.reduce((sum, entry) => sum + entry.copied_size_bytes, 0),
      copied_file_count: copiedPaths.reduce((sum, entry) => sum + entry.copied_file_count, 0),
      copied_sha256: null
    }
  });
}

function copyRecoveryIncidentDirectory({ repoRoot, outputDir, recoveryIncidentRoot }) {
  if (!recoveryIncidentRoot) {
    return notApplicableRecord({
      id: "recovery_incident_pack",
      label: "Recovery incident fixture pack",
      derivation: "optional-input",
      notes: ["Recovery-surface evidence was not requested for this dossier."]
    });
  }

  const absoluteRecoveryIncidentRoot = resolvePathFrom(repoRoot, recoveryIncidentRoot);
  ensure(
    fs.existsSync(absoluteRecoveryIncidentRoot) &&
      fs.statSync(absoluteRecoveryIncidentRoot).isDirectory(),
    `Recovery incident fixture root is missing: ${recoveryIncidentRoot}`
  );

  const summaryPath = path.join(
    absoluteRecoveryIncidentRoot,
    RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME
  );
  ensure(
    fs.existsSync(summaryPath),
    `Recovery incident summary is missing: ${RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME}`
  );
  const summary = readJson(summaryPath);
  validateRecoveryIncidentSummary(summary);

  const recoveryInventory = summary.incidents.map((incident) => ({
    output_relative_path: incident.incident_relative_path,
    size_bytes: incident.size_bytes,
    sha256: incident.sha256
  }));
  const verifiedFiles = validateManagedPackInventory({
    sourceRoot: absoluteRecoveryIncidentRoot,
    manifestFileName: RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME,
    inventory: recoveryInventory,
    label: "Recovery incident pack"
  });
  const normalizedJsonByRelativePath = new Map();
  const normalizedIncidents = summary.incidents.map((incident) => {
    const sourcePath = path.join(absoluteRecoveryIncidentRoot, incident.incident_relative_path);
    const normalized = normalizeRecoveryIncidentPayload(readJson(sourcePath), incident);
    const serialized = `${JSON.stringify(normalized, null, 2)}\n`;
    normalizedJsonByRelativePath.set(incident.incident_relative_path, normalized);
    return {
      scenario_id: incident.scenario_id,
      classification: incident.classification,
      title: incident.title,
      incident_relative_path: incident.incident_relative_path,
      size_bytes: Buffer.byteLength(serialized),
      sha256: crypto.createHash("sha256").update(serialized, "utf8").digest("hex")
    };
  });
  normalizedJsonByRelativePath.set(RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME, {
    format_version: summary.format_version,
    source: summary.source
      ? cloneApprovedJson(summary.source, RECOVERY_APPROVED_KEYS, "Recovery incident source")
      : undefined,
    classifications: summary.classifications.map((classification) => ({
      classification: classification.classification,
      incident_count: classification.incident_count,
      incidents: classification.incidents.map((incident) => ({
        scenario_id: incident.scenario_id,
        incident_relative_path: incident.incident_relative_path
      }))
    })),
    incident_count: normalizedIncidents.length,
    incidents: normalizedIncidents
  });
  const copiedPaths = copyVerifiedPack({
    sourceRoot: absoluteRecoveryIncidentRoot,
    outputDir,
    outputBaseRelativePath: path.join("evidence", "recovery-incident-fixtures"),
    files: verifiedFiles,
    normalizedJsonByRelativePath
  });

  return copiedRecord({
    id: "recovery_incident_pack",
    label: "Recovery incident fixture pack",
    derivation: "optional-input",
    notes: [
      `Incident count: ${summary.incident_count ?? summary.incidents.length}.`,
      `Classifications captured: ${summary.classifications.map((entry) => entry.classification).join(", ") || "none"}.`
    ],
    copied: {
      copied_output_relative_path: "evidence/recovery-incident-fixtures",
      copied_kind: "directory",
      copied_size_bytes: copiedPaths.reduce((sum, entry) => sum + entry.copied_size_bytes, 0),
      copied_file_count: copiedPaths.reduce((sum, entry) => sum + entry.copied_file_count, 0),
      copied_sha256: null
    }
  });
}

function buildFixtureFamilyContext({
  repoRoot,
  outputDir,
  ledger,
  fixtureFamilyId
}) {
  if (!fixtureFamilyId) {
    return {
      context: null,
      records: []
    };
  }

  const family = ledger.families.find((entry) => entry.id === fixtureFamilyId) ?? null;
  ensure(
    family !== null,
    `Unknown fixture family "${fixtureFamilyId}". Run the provenance ledger and choose one of: ${ledger.families.map((entry) => entry.id).join(", ")}`
  );

  const records = family.artifacts.map((artifact, index) => {
    const label = `${family.title} artifact ${index + 1}`;
    if (artifact.available !== true) {
      return missingRecord({
        id: `${fixtureFamilyId}_${index + 1}`,
        label,
        familyId: family.id,
        derivation: "workspace-family",
        sourceWorkspaceRelativePath: artifact.workspace_relative_path,
        missingReason:
          `Fixture provenance ledger marked this artifact as unavailable: ${artifact.workspace_relative_path}.`,
        notes: ["Artifact availability came from the reviewed provenance ledger."]
      });
    }

    return copyWorkspaceFileRecord({
      repoRoot,
      outputDir,
      id: `${fixtureFamilyId}_${index + 1}`,
      label,
      familyId: family.id,
      workspaceRelativePath: artifact.workspace_relative_path,
      notes: ["Artifact copied from the reviewed fixture-family context."]
    });
  });

  return {
    context: {
      kind: "fixture-family",
      family: {
        id: family.id,
        title: family.title,
        provenance_classification: family.provenance_classification,
        owner_commands: Array.isArray(family.owner_commands) ? family.owner_commands : [],
        canonical_docs: Array.isArray(family.canonical_docs) ? family.canonical_docs : []
      }
    },
    records
  };
}

function buildIssueKitContext(issueKitManifest) {
  if (!issueKitManifest) {
    return null;
  }

  return {
    kind: "issue-kit",
    issue_kit: {
      requested_repo_evidence_categories: issueKitManifest.requested_repo_evidence_categories,
      copied_repo_evidence_count: issueKitManifest.repo_evidence.filter(
        (record) => record.status === "copied"
      ).length,
      missing_repo_evidence_count: issueKitManifest.repo_evidence.filter(
        (record) => record.status === "missing"
      ).length
    }
  };
}

function buildReviewDossierSummary({ dossier }) {
  const copiedEntries = dossier.evidence_entries.filter((entry) => entry.status === "copied");
  const missingEntries = dossier.evidence_entries.filter((entry) => entry.status === "missing");
  const notApplicableEntries = dossier.evidence_entries.filter(
    (entry) => entry.status === "not_applicable"
  );

  const lines = [
    "# Public Review Dossier",
    "",
    `- Status: ${dossier.status}`,
    `- Validation profile: ${dossier.validation_profile_id}`,
    `- Primary context: ${dossier.context.kind}`,
    `- Copied evidence entries: ${copiedEntries.length}`,
    `- Linked source-path entries: ${dossier.linked_source_path_count}`,
    `- Missing evidence entries: ${missingEntries.length}`,
    `- Not-included evidence entries: ${notApplicableEntries.length}`,
    ""
  ];

  if (dossier.context.kind === "fixture-family" && dossier.context.family) {
    lines.push(`- Fixture family: ${dossier.context.family.id}`);
    lines.push(
      `- Provenance classification: ${dossier.context.family.provenance_classification}`
    );
    lines.push("");
  } else if (dossier.context.kind === "issue-kit" && dossier.context.issue_kit) {
    lines.push(
      `- Requested repo evidence categories: ${dossier.context.issue_kit.requested_repo_evidence_categories.join(", ") || "none"}`
    );
    lines.push(
      `- Issue-kit repo evidence counts: ${dossier.context.issue_kit.copied_repo_evidence_count} copied, ${dossier.context.issue_kit.missing_repo_evidence_count} missing`
    );
    lines.push("");
  }

  lines.push("## Copied Evidence");
  if (copiedEntries.length === 0) {
    lines.push("- none");
  } else {
    for (const entry of copiedEntries) {
      lines.push(
        `- ${entry.label}: ${entry.copied_output_relative_path} (${entry.copied_kind}, ${entry.copied_file_count} file(s))`
      );
    }
  }
  lines.push("");
  lines.push("## Missing Evidence");
  if (missingEntries.length === 0) {
    lines.push("- none");
  } else {
    for (const entry of missingEntries) {
      lines.push(`- ${entry.label}: ${entry.missing_reason}`);
    }
  }
  lines.push("");
  lines.push("## Not Included");
  if (notApplicableEntries.length === 0) {
    lines.push("- none");
  } else {
    for (const entry of notApplicableEntries) {
      lines.push(`- ${entry.label}: ${entry.notes.join(" ")}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

function writePublicReviewDossierInDirectory({
  repoRoot = process.cwd(),
  validationReceiptPath,
  provenanceLedgerPath = DEFAULT_REVIEW_DOSSIER_PROVENANCE_LEDGER_PATH,
  outputDir,
  issueKitDir = "",
  fixtureFamilyId = "",
  releaseWitnessDir = "",
  recoveryIncidentRoot = ""
} = {}) {
  ensure(validationReceiptPath, "--validation-receipt is required");
  ensure(outputDir, "--output-dir is required");

  const hasIssueKitContext = typeof issueKitDir === "string" && issueKitDir.trim().length > 0;
  const hasFixtureFamilyContext =
    typeof fixtureFamilyId === "string" && fixtureFamilyId.trim().length > 0;

  ensure(
    hasIssueKitContext !== hasFixtureFamilyContext,
    "Exactly one of --issue-kit-dir or --fixture-family is required"
  );

  const resolvedValidationReceiptPath = resolvePathFrom(repoRoot, validationReceiptPath);
  const resolvedProvenanceLedgerPath = resolvePathFrom(repoRoot, provenanceLedgerPath);
  const resolvedOutputDir = resolvePathFrom(repoRoot, outputDir);

  const validationReceiptCopy = copyInputFileRecord({
    id: "validation_receipt",
    label: "Validation receipt",
    derivation: "required-input",
    sourcePath: resolvedValidationReceiptPath,
    outputDir: resolvedOutputDir,
    outputRelativePath: path.join("inputs", "validation-receipt", "receipt.json"),
    validator: validateValidationReceipt,
    normalizer: normalizeValidationReceipt
  });
  const provenanceLedgerCopy = copyInputFileRecord({
    id: "fixture_provenance_ledger",
    label: "Fixture provenance ledger",
    derivation: "required-input",
    sourcePath: resolvedProvenanceLedgerPath,
    outputDir: resolvedOutputDir,
    outputRelativePath: path.join("inputs", "fixture-provenance-ledger", "report.json"),
    validator: validateProvenanceLedger,
    normalizer: normalizeProvenanceLedger
  });

  const issueKitCopy = hasIssueKitContext
    ? copyIssueKitDirectory({
        repoRoot,
        outputDir: resolvedOutputDir,
        issueKitDir
      })
    : null;
  const fixtureFamilyContext = buildFixtureFamilyContext({
    repoRoot,
    outputDir: resolvedOutputDir,
    ledger: provenanceLedgerCopy.manifest,
    fixtureFamilyId
  });

  const compatibilityRecord = copyWorkspaceFileRecord({
    repoRoot,
    outputDir: resolvedOutputDir,
    id: "compatibility_report",
    label: "Compatibility matrix report",
    familyId: "compatibility-matrix",
    workspaceRelativePath: COMPATIBILITY_REPORT_PATH
  });
  const performanceRecord = copyWorkspaceFileRecord({
    repoRoot,
    outputDir: resolvedOutputDir,
    id: "performance_report",
    label: "Performance gates report",
    familyId: "performance-gates",
    workspaceRelativePath: PERFORMANCE_REPORT_PATH
  });
  const releaseWitnessRecord = copyReleaseWitnessDirectory({
    repoRoot,
    outputDir: resolvedOutputDir,
    releaseWitnessDir
  });
  const recoveryIncidentRecord = copyRecoveryIncidentDirectory({
    repoRoot,
    outputDir: resolvedOutputDir,
    recoveryIncidentRoot
  });

  const evidenceEntries = [
    validationReceiptCopy.record,
    provenanceLedgerCopy.record,
    ...(issueKitCopy ? [issueKitCopy.record] : []),
    ...fixtureFamilyContext.records,
    compatibilityRecord,
    performanceRecord,
    releaseWitnessRecord,
    recoveryIncidentRecord
  ];

  const copiedEvidenceCount = evidenceEntries.filter((entry) => entry.status === "copied").length;
  const linkedSourcePathCount = evidenceEntries.filter(
    (entry) =>
      entry.status === "copied" &&
      typeof entry.source_workspace_relative_path === "string"
  ).length;
  const missingEvidenceCount = evidenceEntries.filter((entry) => entry.status === "missing").length;
  const notApplicableEvidenceCount = evidenceEntries.filter(
    (entry) => entry.status === "not_applicable"
  ).length;

  const dossier = {
    format_version: REVIEW_DOSSIER_PACK_FORMAT_VERSION,
    dossier_kind: "public-review-dossier",
    status: missingEvidenceCount > 0 ? "warning" : "ok",
    public_safe: true,
    generated_at: new Date().toISOString(),
    repo: {
      branch: gitValue(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]),
      commit: gitValue(repoRoot, ["rev-parse", "HEAD"])
    },
    boundaries: {
      scope:
        "This dossier composes reviewed public-safe repo evidence into one reviewer handoff pack. It must not package private workspace content or secrets.",
      execution_model:
        "The dossier copies only reviewed public-safe inputs and repo-owned generated evidence. It does not execute product workflows or create new release state.",
      privacy_rule:
        "Missing evidence must stay explicit instead of being backfilled from private machine state."
    },
    validation_profile_id: validationReceiptCopy.manifest.profile.id,
    context:
      issueKitCopy !== null
        ? buildIssueKitContext(issueKitCopy.manifest)
        : fixtureFamilyContext.context,
    evidence_entries: evidenceEntries,
    copied_evidence_count: copiedEvidenceCount,
    linked_source_path_count: linkedSourcePathCount,
    missing_evidence_count: missingEvidenceCount,
    not_applicable_evidence_count: notApplicableEvidenceCount,
    outputs: {
      dossier_manifest: REVIEW_DOSSIER_FILE_NAME,
      dossier_summary: REVIEW_DOSSIER_SUMMARY_FILE_NAME
    }
  };

  const summary = buildReviewDossierSummary({ dossier });
  fs.writeFileSync(
    path.join(resolvedOutputDir, REVIEW_DOSSIER_FILE_NAME),
    `${JSON.stringify(dossier, null, 2)}\n`
  );
  fs.writeFileSync(path.join(resolvedOutputDir, REVIEW_DOSSIER_SUMMARY_FILE_NAME), summary);

  return {
    status: dossier.status,
    format_version: REVIEW_DOSSIER_PACK_FORMAT_VERSION,
    output_dir: resolvedOutputDir,
    copied_evidence_count: copiedEvidenceCount,
    linked_source_path_count: linkedSourcePathCount,
    missing_evidence_count: missingEvidenceCount,
    not_applicable_evidence_count: notApplicableEvidenceCount,
    output_files: {
      dossier_manifest: REVIEW_DOSSIER_FILE_NAME,
      dossier_summary: REVIEW_DOSSIER_SUMMARY_FILE_NAME
    },
    dossier
  };
}

export function writePublicReviewDossier(options = {}) {
  const {
    repoRoot = process.cwd(),
    validationReceiptPath,
    provenanceLedgerPath = DEFAULT_REVIEW_DOSSIER_PROVENANCE_LEDGER_PATH,
    outputDir,
    issueKitDir = "",
    fixtureFamilyId = "",
    releaseWitnessDir = "",
    recoveryIncidentRoot = ""
  } = options;
  ensure(validationReceiptPath, "--validation-receipt is required");
  ensure(outputDir, "--output-dir is required");
  const resolvedValidationReceiptPath = resolvePathFrom(repoRoot, validationReceiptPath);
  const resolvedProvenanceLedgerPath = resolvePathFrom(repoRoot, provenanceLedgerPath);
  const resolvedOutputDir = resolvePathFrom(repoRoot, outputDir);
  const inputPaths = [
    assertSafeInputPath(resolvedValidationReceiptPath, { kind: "file" }),
    assertSafeInputPath(resolvedProvenanceLedgerPath, { kind: "file" })
  ];
  for (const optionalDirectory of [issueKitDir, releaseWitnessDir, recoveryIncidentRoot]) {
    if (optionalDirectory) {
      inputPaths.push(
        assertSafeInputPath(resolvePathFrom(repoRoot, optionalDirectory), {
          kind: "directory"
        })
      );
    }
  }
  for (const workspaceRelativePath of [COMPATIBILITY_REPORT_PATH, PERFORMANCE_REPORT_PATH]) {
    const candidate = path.join(repoRoot, workspaceRelativePath);
    if (fs.existsSync(candidate)) {
      inputPaths.push(assertSafeInputPath(candidate));
    }
  }
  const provenanceLedger = readJson(resolvedProvenanceLedgerPath);
  if (fixtureFamilyId && Array.isArray(provenanceLedger.families)) {
    const family = provenanceLedger.families.find((entry) => entry.id === fixtureFamilyId);
    for (const artifact of family?.artifacts ?? []) {
      if (typeof artifact.workspace_relative_path !== "string") {
        continue;
      }
      const candidate = path.join(repoRoot, artifact.workspace_relative_path);
      if (fs.existsSync(candidate)) {
        inputPaths.push(assertSafeInputPath(candidate));
      }
    }
  }

  const atomic = buildAtomicPublicSafeArtifact({
    outputPath: resolvedOutputDir,
    inputPaths,
    build: (temporaryOutputDir) =>
      writePublicReviewDossierInDirectory({
        ...options,
        repoRoot,
        validationReceiptPath: resolvedValidationReceiptPath,
        provenanceLedgerPath: resolvedProvenanceLedgerPath,
        outputDir: temporaryOutputDir,
        issueKitDir,
        fixtureFamilyId,
        releaseWitnessDir,
        recoveryIncidentRoot
      })
  });
  return {
    ...atomic.result,
    output_dir: atomic.outputPath
  };
}

export function runPublicReviewDossierCommand({
  repoRoot = process.cwd(),
  argv = process.argv
} = {}) {
  const result = writePublicReviewDossier({
    repoRoot,
    validationReceiptPath: readOption("validation-receipt", "", argv),
    provenanceLedgerPath: readOption(
      "provenance-ledger",
      DEFAULT_REVIEW_DOSSIER_PROVENANCE_LEDGER_PATH,
      argv
    ),
    outputDir: readOption("output-dir", "", argv),
    issueKitDir: readOption("issue-kit-dir", "", argv),
    fixtureFamilyId: readOption("fixture-family", "", argv),
    releaseWitnessDir: readOption("release-witness-dir", "", argv),
    recoveryIncidentRoot: readOption("recovery-incident-root", "", argv)
  });

  console.log(
    `Wrote public review dossier to ${result.output_dir}: ${result.copied_evidence_count} copied, ${result.missing_evidence_count} missing, ${result.not_applicable_evidence_count} not included, status ${result.status}.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runPublicReviewDossierCommand();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
