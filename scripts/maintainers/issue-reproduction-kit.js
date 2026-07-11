#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { readOption } from "../release/cli-options.js";
import {
  assertNoSymlinkComponents,
  buildAtomicPublicSafeArtifact,
  copySafeFile,
  readSafeJson,
  sha256File
} from "../public-safe-artifacts.js";

export const ISSUE_KIT_FORMAT_VERSION = 1;
export const ISSUE_KIT_FILE_NAME = "issue-reproduction-kit.json";
export const ISSUE_SUMMARY_FILE_NAME = "issue-summary.md";
export const SUPPORT_BUNDLE_COPY_NAME = "support-bundle.json";
const SUPPORTED_EVIDENCE_CATEGORIES = Object.freeze([
  "transfer-fixtures",
  "compatibility",
  "performance",
  "release-evidence"
]);
export const DEFAULT_EVIDENCE_CATEGORIES = Object.freeze([
  "transfer-fixtures",
  "compatibility"
]);
export const PUBLIC_SAFE_REPO_EVIDENCE = Object.freeze([
  {
    id: "release_evidence_ledger",
    category: "release-evidence",
    label: "Release evidence ledger",
    workspaceRelativePath: "release-publish/release-evidence-ledger.json",
    supportBundleKey: "release_evidence_ledger"
  },
  {
    id: "transfer_fixture_catalog",
    category: "transfer-fixtures",
    label: "Transfer fixture catalog",
    workspaceRelativePath: "artifacts/transfer-fixtures/catalog.json",
    supportBundleKey: "transfer_fixture_catalog"
  },
  {
    id: "performance_report",
    category: "performance",
    label: "Performance gates report",
    workspaceRelativePath: "artifacts/performance-gates/report.json",
    supportBundleKey: "performance_report"
  },
  {
    id: "compatibility_report",
    category: "compatibility",
    label: "Compatibility matrix report",
    workspaceRelativePath: "artifacts/compatibility-matrix/report.json",
    supportBundleKey: null
  }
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

function ensureAllowedKeys(record, allowedKeys, label) {
  const unexpected = Object.keys(record).filter((key) => !allowedKeys.includes(key));
  ensure(unexpected.length === 0, `${label} contains unexpected keys: ${unexpected.join(", ")}`);
}

function ensureNullableString(value, label) {
  ensure(value === null || typeof value === "string", `${label} must be a string or null`);
}

function ensureNonnegativeInteger(value, label) {
  ensure(Number.isInteger(value) && value >= 0, `${label} must be a nonnegative integer`);
}

function toPortablePath(value) {
  return value.split(path.sep).join("/");
}

function resolvePathFrom(baseDir, targetPath) {
  if (!targetPath) {
    return "";
  }

  if (path.isAbsolute(targetPath)) {
    return targetPath;
  }

  return path.resolve(baseDir, targetPath);
}

function readJson(filePath) {
  return readSafeJson(filePath);
}

function copyFileToOutput({ sourcePath, outputDir, outputRelativePath }) {
  const copied = copySafeFile(sourcePath, outputDir, outputRelativePath);
  return {
    output_relative_path: toPortablePath(outputRelativePath),
    size_bytes: copied.sizeBytes,
    sha256: copied.sha256
  };
}

function normalizeFacts(pointer) {
  if (!Array.isArray(pointer?.facts)) {
    return [];
  }

  return pointer.facts
    .filter(
      (fact) =>
        fact &&
        typeof fact === "object" &&
        typeof fact.key === "string" &&
        typeof fact.value === "string"
    )
    .map((fact) => ({
      key: fact.key,
      value: fact.value
    }));
}

function normalizeDiagnostics(supportBundle) {
  if (!Array.isArray(supportBundle?.diagnostics)) {
    return [];
  }

  return supportBundle.diagnostics
    .filter(
      (diagnostic) =>
        diagnostic &&
        typeof diagnostic === "object" &&
        typeof diagnostic.message === "string"
    )
    .map((diagnostic) => ({
      source: typeof diagnostic.source === "string" ? diagnostic.source : "unknown",
      level: typeof diagnostic.level === "string" ? diagnostic.level : "warning",
      code: typeof diagnostic.code === "string" ? diagnostic.code : "unknown",
      message: diagnostic.message
    }));
}

function formatBoolean(value) {
  if (value === true) {
    return "yes";
  }

  if (value === false) {
    return "no";
  }

  return "unknown";
}

function formatValue(value) {
  return value ?? "unknown";
}

function normalizeEvidenceCategories(includeCategories) {
  if (Array.isArray(includeCategories)) {
    const normalized = [
      ...new Set(includeCategories.map((value) => value.trim()).filter(Boolean))
    ];
    ensure(normalized.length > 0, "At least one evidence category must be requested");

    const invalid = normalized.filter(
      (category) => !SUPPORTED_EVIDENCE_CATEGORIES.includes(category)
    );
    ensure(
      invalid.length === 0,
      `Unsupported evidence categories: ${invalid.join(", ")}`
    );

    return SUPPORTED_EVIDENCE_CATEGORIES.filter((category) =>
      normalized.includes(category)
    );
  }

  const rawValue =
    typeof includeCategories === "string" ? includeCategories.trim() : "";
  if (rawValue.length === 0) {
    return [...DEFAULT_EVIDENCE_CATEGORIES];
  }

  if (rawValue === "all") {
    return [...SUPPORTED_EVIDENCE_CATEGORIES];
  }

  return normalizeEvidenceCategories(rawValue.split(","));
}

function validateSupportBundleContract(supportBundle) {
  ensure(
    isRecord(supportBundle),
    "Support bundle must be a JSON object"
  );
  ensure(
    supportBundle.format_version === 1,
    `Unsupported support bundle format version: ${supportBundle.format_version ?? "unknown"}`
  );
  ensure(isRecord(supportBundle.app), "Support bundle app summary is required.");
  ensure(
    isRecord(supportBundle.app.updater),
    "Support bundle updater summary is required."
  );
  ensure(
    isRecord(supportBundle.workspace),
    "Support bundle workspace summary is required."
  );
  ensure(
    isRecord(supportBundle.settings),
    "Support bundle settings summary is required."
  );
  ensure(
    Array.isArray(supportBundle.settings.included_settings),
    "Support bundle included settings must be an array."
  );
  ensure(
    Array.isArray(supportBundle.settings.redacted_keys),
    "Support bundle redacted keys must be an array."
  );
  ensure(
    supportBundle.settings.included_settings.every(
      (entry) => isRecord(entry) && typeof entry.key === "string" && typeof entry.value === "string"
    ),
    "Support bundle included settings entries must contain string key/value pairs."
  );
  ensure(
    supportBundle.settings.redacted_keys.every((entry) => typeof entry === "string"),
    "Support bundle redacted keys must be strings."
  );
  ensure(
    isRecord(supportBundle.repo_evidence),
    "Support bundle repo evidence summary is required."
  );
  ensure(
    Array.isArray(supportBundle.diagnostics),
    "Support bundle diagnostics must be an array."
  );
  ensure(
    supportBundle.diagnostics.every(
      (entry) => isRecord(entry) && typeof entry.message === "string"
    ),
    "Support bundle diagnostics entries must contain a message."
  );
  ensure(
    Array.isArray(supportBundle.redactions),
    "Support bundle redactions must be an array."
  );
  ensure(
    supportBundle.redactions.every((entry) => typeof entry === "string"),
    "Support bundle redactions must be strings."
  );
  ensureAllowedKeys(
    supportBundle,
    ["format_version", "app", "workspace", "settings", "repo_evidence", "diagnostics", "redactions"],
    "Support bundle"
  );
  ensureAllowedKeys(supportBundle.app, ["version", "platform", "arch", "updater"], "Support bundle app");
  ensureAllowedKeys(
    supportBundle.app.updater,
    ["enabled", "current_version", "platform", "disabled_reason"],
    "Support bundle updater"
  );
  ensure(typeof supportBundle.app.version === "string", "Support bundle app version must be a string");
  ensure(typeof supportBundle.app.platform === "string", "Support bundle app platform must be a string");
  ensure(typeof supportBundle.app.arch === "string", "Support bundle app arch must be a string");
  ensure(typeof supportBundle.app.updater.enabled === "boolean", "Support bundle updater enabled must be a boolean");
  ensureNullableString(supportBundle.app.updater.current_version, "Support bundle updater current_version");
  ensureNullableString(supportBundle.app.updater.platform, "Support bundle updater platform");
  ensureNullableString(supportBundle.app.updater.disabled_reason, "Support bundle updater disabled_reason");
  ensureAllowedKeys(
    supportBundle.workspace,
    [
      "encrypted",
      "lock_enabled",
      "lock_session_locked",
      "total_projects",
      "active_projects",
      "total_tasks",
      "overdue_tasks"
    ],
    "Support bundle workspace"
  );
  for (const key of ["encrypted", "lock_enabled", "lock_session_locked"]) {
    ensure(typeof supportBundle.workspace[key] === "boolean", `Support bundle workspace ${key} must be a boolean`);
  }
  for (const key of ["total_projects", "active_projects", "total_tasks", "overdue_tasks"]) {
    ensureNonnegativeInteger(supportBundle.workspace[key], `Support bundle workspace ${key}`);
  }
  ensureAllowedKeys(
    supportBundle.settings,
    ["total_settings", "included_settings", "redacted_keys"],
    "Support bundle settings"
  );
  ensureNonnegativeInteger(supportBundle.settings.total_settings, "Support bundle settings total_settings");
  for (const entry of supportBundle.settings.included_settings) {
    ensureAllowedKeys(entry, ["key", "value"], "Support bundle included setting");
    ensure(entry.key === "locale", `Support bundle included setting is not public-safe: ${entry.key}`);
    ensure(typeof entry.value === "string", "Support bundle included setting value must be a string");
  }
  ensureAllowedKeys(
    supportBundle.repo_evidence,
    ["release_evidence_ledger", "transfer_fixture_catalog", "performance_report"],
    "Support bundle repo evidence"
  );
  for (const [key, pointer] of Object.entries(supportBundle.repo_evidence)) {
    ensure(isRecord(pointer), `Support bundle repo evidence ${key} must be an object`);
    ensureAllowedKeys(
      pointer,
      ["available", "workspace_relative_path", "size_bytes", "sha256", "facts"],
      `Support bundle repo evidence ${key}`
    );
    ensure(typeof pointer.available === "boolean", `Support bundle repo evidence ${key} available must be a boolean`);
    ensure(typeof pointer.workspace_relative_path === "string", `Support bundle repo evidence ${key} path must be a string`);
    ensure(pointer.size_bytes === null || (Number.isInteger(pointer.size_bytes) && pointer.size_bytes >= 0), `Support bundle repo evidence ${key} size must be null or nonnegative integer`);
    ensure(pointer.sha256 === null || typeof pointer.sha256 === "string", `Support bundle repo evidence ${key} sha256 must be a string or null`);
    ensure(Array.isArray(pointer.facts), `Support bundle repo evidence ${key} facts must be an array`);
    for (const fact of pointer.facts) {
      ensure(isRecord(fact), `Support bundle repo evidence ${key} fact must be an object`);
      ensureAllowedKeys(fact, ["key", "value"], `Support bundle repo evidence ${key} fact`);
      ensure(typeof fact.key === "string" && typeof fact.value === "string", `Support bundle repo evidence ${key} fact fields must be strings`);
    }
  }
  for (const diagnostic of supportBundle.diagnostics) {
    ensureAllowedKeys(
      diagnostic,
      ["source", "level", "code", "message"],
      "Support bundle diagnostic"
    );
    for (const key of ["source", "level", "code", "message"]) {
      ensure(typeof diagnostic[key] === "string", `Support bundle diagnostic ${key} must be a string`);
    }
  }
}

function normalizedSupportBundlePayload(supportBundle) {
  return {
    format_version: 1,
    app: {
      version: supportBundle.app.version ?? null,
      platform: supportBundle.app.platform ?? null,
      arch: supportBundle.app.arch ?? null,
      updater: {
        enabled: supportBundle.app.updater.enabled ?? null,
        current_version: supportBundle.app.updater.current_version ?? null,
        platform: supportBundle.app.updater.platform ?? null,
        disabled_reason: supportBundle.app.updater.disabled_reason ?? null
      }
    },
    workspace: {
      encrypted: supportBundle.workspace.encrypted ?? null,
      lock_enabled: supportBundle.workspace.lock_enabled ?? null,
      lock_session_locked: supportBundle.workspace.lock_session_locked ?? null,
      total_projects: supportBundle.workspace.total_projects ?? null,
      active_projects: supportBundle.workspace.active_projects ?? null,
      total_tasks: supportBundle.workspace.total_tasks ?? null,
      overdue_tasks: supportBundle.workspace.overdue_tasks ?? null
    },
    settings: {
      total_settings: supportBundle.settings.total_settings ?? null,
      included_settings: supportBundle.settings.included_settings.map((entry) => ({
        key: entry.key,
        value: entry.value
      })),
      redacted_keys: [...supportBundle.settings.redacted_keys]
    },
    repo_evidence: Object.fromEntries(
      PUBLIC_SAFE_REPO_EVIDENCE.filter((descriptor) => descriptor.supportBundleKey)
        .filter((descriptor) => isRecord(supportBundle.repo_evidence[descriptor.supportBundleKey]))
        .map((descriptor) => {
          const pointer = supportBundle.repo_evidence[descriptor.supportBundleKey];
          return [
            descriptor.supportBundleKey,
            {
              available: typeof pointer.available === "boolean" ? pointer.available : null,
              workspace_relative_path:
                typeof pointer.workspace_relative_path === "string"
                  ? pointer.workspace_relative_path
                  : null,
              size_bytes: Number.isInteger(pointer.size_bytes) ? pointer.size_bytes : null,
              sha256: typeof pointer.sha256 === "string" ? pointer.sha256 : null,
              facts: normalizeFacts(pointer)
            }
          ];
        })
    ),
    diagnostics: normalizeDiagnostics(supportBundle),
    redactions: [...supportBundle.redactions]
  };
}

function normalizeSupportBundleSummary(supportBundle, supportBundleCopy) {
  return {
    format_version: supportBundle?.format_version ?? null,
    copied_output_relative_path: supportBundleCopy.output_relative_path,
    copied_size_bytes: supportBundleCopy.size_bytes,
    copied_sha256: supportBundleCopy.sha256,
    file_name: path.basename(supportBundleCopy.output_relative_path),
    app: {
      version: supportBundle?.app?.version ?? null,
      platform: supportBundle?.app?.platform ?? null,
      arch: supportBundle?.app?.arch ?? null,
      updater: {
        enabled: supportBundle?.app?.updater?.enabled ?? null,
        current_version: supportBundle?.app?.updater?.current_version ?? null,
        platform: supportBundle?.app?.updater?.platform ?? null,
        disabled_reason: supportBundle?.app?.updater?.disabled_reason ?? null
      }
    },
    workspace: {
      encrypted: supportBundle?.workspace?.encrypted ?? null,
      lock_enabled: supportBundle?.workspace?.lock_enabled ?? null,
      lock_session_locked: supportBundle?.workspace?.lock_session_locked ?? null,
      total_projects: supportBundle?.workspace?.total_projects ?? null,
      active_projects: supportBundle?.workspace?.active_projects ?? null,
      total_tasks: supportBundle?.workspace?.total_tasks ?? null,
      overdue_tasks: supportBundle?.workspace?.overdue_tasks ?? null
    },
    settings: {
      total_settings: supportBundle?.settings?.total_settings ?? null,
      included_settings: Array.isArray(supportBundle?.settings?.included_settings)
        ? supportBundle.settings.included_settings
        : [],
      redacted_keys: Array.isArray(supportBundle?.settings?.redacted_keys)
        ? supportBundle.settings.redacted_keys
        : []
    },
    diagnostics: normalizeDiagnostics(supportBundle),
    redactions: Array.isArray(supportBundle?.redactions) ? supportBundle.redactions : []
  };
}

function buildMissingReason({
  descriptor,
  listedInSupportBundle,
  advertisedAvailable,
  repoFileExists
}) {
  if (repoFileExists) {
    return null;
  }

  if (!descriptor.supportBundleKey) {
    return "This repo-owned evidence is absent from the current checkout and is not part of the support-bundle pointer contract.";
  }

  if (!listedInSupportBundle) {
    return "Repo-owned evidence was not listed by the support bundle and is absent from this checkout.";
  }

  if (advertisedAvailable === true) {
    return "Support bundle advertised this evidence, but the repo-owned file is absent from this checkout.";
  }

  if (advertisedAvailable === false) {
    return "Support bundle marked this evidence unavailable and the repo-owned file is absent from this checkout.";
  }

  return "Repo-owned evidence is absent from this checkout.";
}

function buildSupportBundlePointerSummary(descriptor, supportBundle) {
  const repoEvidence = supportBundle?.repo_evidence ?? {};
  const pointer = descriptor.supportBundleKey ? repoEvidence[descriptor.supportBundleKey] : null;
  const listedInSupportBundle = Boolean(pointer);
  const advertisedPath =
    typeof pointer?.workspace_relative_path === "string"
      ? pointer.workspace_relative_path
      : null;

  return {
    pointer,
    listedInSupportBundle,
    advertisedAvailable:
      typeof pointer?.available === "boolean" ? pointer.available : null,
    advertisedPath,
    unexpectedAdvertisedPath:
      advertisedPath && advertisedPath !== descriptor.workspaceRelativePath
        ? advertisedPath
        : null
  };
}

function buildEvidenceRecord({ descriptor, repoRoot, outputDir, supportBundle }) {
  const {
    pointer,
    listedInSupportBundle,
    advertisedAvailable,
    advertisedPath,
    unexpectedAdvertisedPath
  } = buildSupportBundlePointerSummary(descriptor, supportBundle);
  const repoFilePath = path.join(repoRoot, descriptor.workspaceRelativePath);
  const repoFileExists = fs.existsSync(repoFilePath);
  const notes = [];

  let copiedArtifact = null;
  if (repoFileExists) {
    copiedArtifact = copyFileToOutput({
      sourcePath: repoFilePath,
      outputDir,
      outputRelativePath: path.join("evidence", descriptor.workspaceRelativePath)
    });
  }

  if (unexpectedAdvertisedPath) {
    notes.push(
      `Support bundle listed ${unexpectedAdvertisedPath}, but the issue kit only trusts the repo allowlist path ${descriptor.workspaceRelativePath}.`
    );
  }

  if (advertisedAvailable === false && repoFileExists) {
    notes.push(
      "Support bundle marked this evidence unavailable, but the current repo checkout has a public-safe copy."
    );
  }

  if (advertisedAvailable === true && !repoFileExists) {
    notes.push(
      "Support bundle expected this evidence, but the current repo checkout does not have the file."
    );
  }

  if (
    advertisedAvailable === true &&
    repoFileExists &&
    pointer?.sha256 &&
    pointer.sha256 !== copiedArtifact.sha256
  ) {
    notes.push("Current repo evidence SHA-256 does not match the supplied support bundle pointer.");
  }

  if (
    advertisedAvailable === true &&
    repoFileExists &&
    typeof pointer?.size_bytes === "number" &&
    pointer.size_bytes !== copiedArtifact.size_bytes
  ) {
    notes.push("Current repo evidence size does not match the supplied support bundle pointer.");
  }

  return {
    id: descriptor.id,
    category: descriptor.category,
    label: descriptor.label,
    workspace_relative_path: descriptor.workspaceRelativePath,
    support_bundle_key: descriptor.supportBundleKey,
    support_bundle: {
      listed: listedInSupportBundle,
      advertised_available: advertisedAvailable,
      workspace_relative_path:
        advertisedPath && advertisedPath === descriptor.workspaceRelativePath
          ? advertisedPath
          : null,
      unexpected_workspace_relative_path: unexpectedAdvertisedPath,
      size_bytes: typeof pointer?.size_bytes === "number" ? pointer.size_bytes : null,
      sha256: typeof pointer?.sha256 === "string" ? pointer.sha256 : null,
      facts: normalizeFacts(pointer)
    },
    status: repoFileExists ? "copied" : "missing",
    copied_output_relative_path: copiedArtifact?.output_relative_path ?? null,
    copied_size_bytes: copiedArtifact?.size_bytes ?? null,
    copied_sha256: copiedArtifact?.sha256 ?? null,
    missing_reason: buildMissingReason({
      descriptor,
      listedInSupportBundle,
      advertisedAvailable,
      repoFileExists
    }),
    notes
  };
}

function buildSkippedEvidenceRecord({ descriptor, supportBundle }) {
  const {
    pointer,
    listedInSupportBundle,
    advertisedAvailable,
    advertisedPath,
    unexpectedAdvertisedPath
  } = buildSupportBundlePointerSummary(descriptor, supportBundle);

  return {
    id: descriptor.id,
    category: descriptor.category,
    label: descriptor.label,
    workspace_relative_path: descriptor.workspaceRelativePath,
    support_bundle_key: descriptor.supportBundleKey,
    support_bundle: {
      listed: listedInSupportBundle,
      advertised_available: advertisedAvailable,
      workspace_relative_path:
        advertisedPath && advertisedPath === descriptor.workspaceRelativePath
          ? advertisedPath
          : null,
      unexpected_workspace_relative_path: unexpectedAdvertisedPath,
      size_bytes: typeof pointer?.size_bytes === "number" ? pointer.size_bytes : null,
      sha256: typeof pointer?.sha256 === "string" ? pointer.sha256 : null,
      facts: normalizeFacts(pointer)
    },
    status: "not_requested",
    copied_output_relative_path: null,
    copied_size_bytes: null,
    copied_sha256: null,
    missing_reason: null,
    notes: [
      "This repo-owned evidence category was intentionally excluded from the issue kit."
    ]
  };
}

function buildIssueSummaryMarkdown({ kit }) {
  const copiedRepoEvidence = kit.repo_evidence.filter((record) => record.status === "copied");
  const missingRepoEvidence = kit.repo_evidence.filter((record) => record.status === "missing");
  const skippedRepoEvidence = kit.repo_evidence.filter(
    (record) => record.status === "not_requested"
  );
  const diagnostics = kit.support_bundle.diagnostics;
  const redactions = kit.support_bundle.redactions;

  const requestedCategories = kit.requested_repo_evidence_categories
    .map((category) => `- \`${category}\``)
    .join("\n");

  const copiedLines =
    copiedRepoEvidence.length > 0
      ? copiedRepoEvidence
          .map(
            (record) =>
              `- \`${record.copied_output_relative_path}\` (${record.label}; source \`${record.workspace_relative_path}\`)`
          )
          .join("\n")
      : "- None";

  const missingLines =
    missingRepoEvidence.length > 0
      ? missingRepoEvidence
          .map(
            (record) =>
              `- \`${record.workspace_relative_path}\`: ${record.missing_reason}`
          )
          .join("\n")
      : "- None";

  const skippedLines =
    skippedRepoEvidence.length > 0
      ? skippedRepoEvidence
          .map(
            (record) =>
              `- \`${record.category}\`: ${record.label} (\`${record.workspace_relative_path}\`)`
          )
          .join("\n")
      : "- None";

  const diagnosticLines =
    diagnostics.length > 0
      ? diagnostics
          .map(
            (diagnostic) =>
              `- [${diagnostic.level}] ${diagnostic.source}/${diagnostic.code}: ${diagnostic.message}`
          )
          .join("\n")
      : "- None";

  const redactionLines =
    redactions.length > 0
      ? redactions.map((redaction) => `- \`${redaction}\``).join("\n")
      : "- None listed";

  return `# Issue Reproduction Summary

This summary is public-safe and diagnostic-only. It is derived from one exported support bundle plus selected repo-owned safe evidence copied from the current checkout.

## Summary

Describe the problem clearly.

## Environment

- Platform: ${formatValue(kit.support_bundle.app.platform)}
- Architecture: ${formatValue(kit.support_bundle.app.arch)}
- App version: ${formatValue(kit.support_bundle.app.version)}
- Workspace encrypted: ${formatBoolean(kit.support_bundle.workspace.encrypted)}
- Workspace lock enabled: ${formatBoolean(kit.support_bundle.workspace.lock_enabled)}
- Workspace session locked: ${formatBoolean(kit.support_bundle.workspace.lock_session_locked)}
- Total projects: ${formatValue(kit.support_bundle.workspace.total_projects)}
- Active projects: ${formatValue(kit.support_bundle.workspace.active_projects)}
- Total tasks: ${formatValue(kit.support_bundle.workspace.total_tasks)}
- Overdue tasks: ${formatValue(kit.support_bundle.workspace.overdue_tasks)}

## Requested Repo Evidence Categories

${requestedCategories}

## Safe Attachments

- Machine-readable issue kit: \`${ISSUE_KIT_FILE_NAME}\`
- Copied support bundle: \`${kit.support_bundle.copied_output_relative_path}\`
${copiedLines}

## Missing Requested Repo-Owned Evidence

${missingLines}

## Not Requested Repo-Owned Evidence

${skippedLines}

## Support Bundle Diagnostics

${diagnosticLines}

## Steps to Reproduce

1. Add the exact reproduction path or public fixture flow.
2. Record the exact command or UI entrypoint used.
3. State whether the failure reproduced locally, in PR CI, or in post-merge \`main\` CI.

## Expected Behavior

Describe what should have happened.

## Actual Behavior

Describe what happened instead.

## Notes

- This kit excludes private workspace rows, attachment blobs, passphrases, pin hashes, raw command logs, and absolute paths.
- This kit is not a backup, not an import/export artifact, and not a substitute for manual reproduction steps.
- Support-bundle redactions:
${redactionLines}
`;
}

function buildIssueReproductionKitInDirectory({
  repoRoot,
  absoluteSupportBundlePath,
  absoluteOutputDir,
  includeCategories = DEFAULT_EVIDENCE_CATEGORIES
}) {
  const requestedEvidenceCategories = normalizeEvidenceCategories(includeCategories);
  ensure(
    fs.existsSync(absoluteSupportBundlePath),
    `Support bundle not found: ${path.basename(absoluteSupportBundlePath)}`
  );

  const supportBundle = readJson(absoluteSupportBundlePath);
  validateSupportBundleContract(supportBundle);
  const publicSupportBundle = normalizedSupportBundlePayload(supportBundle);
  const supportBundleOutputRelativePath = path.join(
    "evidence",
    "support-bundle",
    SUPPORT_BUNDLE_COPY_NAME
  );
  const supportBundleOutputPath = path.join(absoluteOutputDir, supportBundleOutputRelativePath);
  fs.mkdirSync(path.dirname(supportBundleOutputPath), { recursive: true });
  fs.writeFileSync(
    supportBundleOutputPath,
    `${JSON.stringify(publicSupportBundle, null, 2)}\n`,
    { flag: "wx" }
  );
  const supportBundleCopy = {
    output_relative_path: toPortablePath(supportBundleOutputRelativePath),
    size_bytes: fs.lstatSync(supportBundleOutputPath).size,
    sha256: sha256File(supportBundleOutputPath)
  };

  const normalizedSupportBundle = normalizeSupportBundleSummary(
    supportBundle,
    supportBundleCopy
  );
  const repoEvidence = PUBLIC_SAFE_REPO_EVIDENCE.map((descriptor) =>
    requestedEvidenceCategories.includes(descriptor.category)
      ? buildEvidenceRecord({
          descriptor,
          repoRoot,
          outputDir: absoluteOutputDir,
          supportBundle
        })
      : buildSkippedEvidenceRecord({
          descriptor,
          supportBundle
        })
  );

  const kit = {
    format_version: ISSUE_KIT_FORMAT_VERSION,
    kit_kind: "issue-reproduction-kit",
    public_safe_contract: true,
    requested_repo_evidence_categories: requestedEvidenceCategories,
    guidance: [
      "diagnostic_only",
      "selected_repo_owned_evidence_only",
      "attach_issue_summary_and_machine_readable_manifest",
      "do_not_attach_live_workspace_or_.900proj_by_default"
    ],
    outputs: {
      issue_summary: ISSUE_SUMMARY_FILE_NAME,
      support_bundle_copy: normalizedSupportBundle.copied_output_relative_path
    },
    support_bundle: normalizedSupportBundle,
    repo_evidence: repoEvidence
  };

  const issueSummary = buildIssueSummaryMarkdown({ kit });
  const issueSummaryPath = path.join(absoluteOutputDir, ISSUE_SUMMARY_FILE_NAME);
  fs.writeFileSync(issueSummaryPath, issueSummary, { flag: "wx" });
  kit.managed_inventory = [
    {
      output_relative_path: ISSUE_SUMMARY_FILE_NAME,
      size_bytes: fs.lstatSync(issueSummaryPath).size,
      sha256: sha256File(issueSummaryPath)
    },
    {
      output_relative_path: normalizedSupportBundle.copied_output_relative_path,
      size_bytes: normalizedSupportBundle.copied_size_bytes,
      sha256: normalizedSupportBundle.copied_sha256
    },
    ...repoEvidence
      .filter((record) => record.status === "copied")
      .map((record) => ({
        output_relative_path: record.copied_output_relative_path,
        size_bytes: record.copied_size_bytes,
        sha256: record.copied_sha256
      }))
  ].sort((left, right) =>
    left.output_relative_path.localeCompare(right.output_relative_path)
  );
  fs.writeFileSync(
    path.join(absoluteOutputDir, ISSUE_KIT_FILE_NAME),
    `${JSON.stringify(kit, null, 2)}\n`,
    { flag: "wx" }
  );

  const copiedRepoEvidence = repoEvidence.filter((record) => record.status === "copied");
  const missingRepoEvidence = repoEvidence.filter((record) => record.status === "missing");
  const skippedRepoEvidence = repoEvidence.filter(
    (record) => record.status === "not_requested"
  );

  return {
    status: "ok",
    format_version: ISSUE_KIT_FORMAT_VERSION,
    requested_repo_evidence_categories: requestedEvidenceCategories,
    output_files: {
      issue_reproduction_kit: ISSUE_KIT_FILE_NAME,
      issue_summary: ISSUE_SUMMARY_FILE_NAME,
      support_bundle_copy: normalizedSupportBundle.copied_output_relative_path
    },
    copied_repo_evidence_count: copiedRepoEvidence.length,
    missing_repo_evidence_count: missingRepoEvidence.length,
    skipped_repo_evidence_count: skippedRepoEvidence.length,
    copied_repo_evidence: copiedRepoEvidence.map((record) => ({
      id: record.id,
      category: record.category,
      workspace_relative_path: record.workspace_relative_path,
      copied_output_relative_path: record.copied_output_relative_path,
      notes: record.notes
    })),
    missing_repo_evidence: missingRepoEvidence.map((record) => ({
      id: record.id,
      category: record.category,
      workspace_relative_path: record.workspace_relative_path,
      missing_reason: record.missing_reason,
      notes: record.notes
    })),
    skipped_repo_evidence: skippedRepoEvidence.map((record) => ({
      id: record.id,
      category: record.category,
      workspace_relative_path: record.workspace_relative_path,
      notes: record.notes
    }))
  };
}

export function buildIssueReproductionKit({
  repoRoot = process.cwd(),
  supportBundlePath,
  outputDir,
  includeCategories = DEFAULT_EVIDENCE_CATEGORIES
}) {
  ensure(supportBundlePath, "--support-bundle is required");
  ensure(outputDir, "--output-dir is required");
  const absoluteSupportBundlePath = resolvePathFrom(repoRoot, supportBundlePath);
  const absoluteOutputDir = resolvePathFrom(repoRoot, outputDir);
  ensure(
    fs.existsSync(absoluteSupportBundlePath),
    `Support bundle not found: ${path.basename(absoluteSupportBundlePath)}`
  );
  const inputPaths = [
    absoluteSupportBundlePath,
    ...PUBLIC_SAFE_REPO_EVIDENCE.map((descriptor) => {
      const candidate = path.join(repoRoot, descriptor.workspaceRelativePath);
      assertNoSymlinkComponents(candidate, { allowMissing: true });
      return candidate;
    }).filter((candidate) => fs.existsSync(candidate))
  ];
  return buildAtomicPublicSafeArtifact({
    outputPath: absoluteOutputDir,
    inputPaths,
    build: (temporaryOutputDir) =>
      buildIssueReproductionKitInDirectory({
        repoRoot,
        absoluteSupportBundlePath,
        absoluteOutputDir: temporaryOutputDir,
        includeCategories
      })
  }).result;
}

export function runIssueReproductionKitCommand({
  repoRoot = process.cwd(),
  supportBundlePath = readOption("support-bundle", ""),
  outputDir = readOption("output-dir", ""),
  includeCategories = readOption("include", "")
} = {}) {
  try {
    return buildIssueReproductionKit({
      repoRoot,
      supportBundlePath,
      outputDir,
      includeCategories
    });
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runIssueReproductionKitCommand();
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "ok") {
    process.exit(1);
  }
}
