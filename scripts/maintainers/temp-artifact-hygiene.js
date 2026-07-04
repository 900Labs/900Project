#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const TEMP_ARTIFACT_HYGIENE_GUIDE_PATH = "docs/process/temp-artifact-hygiene.md";
export const TEMP_ARTIFACT_PREFIX = "900project-";
export const DEFAULT_MIN_AGE_MINUTES = 10;
export const VERIFY_KEEP_CARGO_TARGET_DIR_ENV_VAR = "VERIFY_KEEP_CARGO_TARGET_DIR";

const TEST_ROOT_OVERRIDE_ENV_VAR = "MAINTAINER_TEMP_HYGIENE_ROOTS";

function fail(message) {
  throw new Error(message);
}

function ensure(condition, message) {
  if (!condition) {
    fail(message);
  }
}

function normalizeRootCandidate(rootPath) {
  const trimmed = rootPath.trim();
  ensure(trimmed.length > 0, "Temp root override entries must not be empty");

  return path.resolve(trimmed);
}

function safeRealPath(filePath) {
  try {
    return fs.realpathSync.native(filePath);
  } catch {
    return filePath;
  }
}

function rootCandidatesFromEnv(env) {
  if (typeof env[TEST_ROOT_OVERRIDE_ENV_VAR] !== "string") {
    return [];
  }

  return env[TEST_ROOT_OVERRIDE_ENV_VAR]
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .map(normalizeRootCandidate);
}

export function discoverTempRoots({ env = process.env } = {}) {
  const rootCandidates = [
    ...rootCandidatesFromEnv(env),
    typeof env.TMPDIR === "string" ? normalizeRootCandidate(env.TMPDIR) : null,
    normalizeRootCandidate(os.tmpdir()),
    normalizeRootCandidate("/tmp"),
    normalizeRootCandidate("/private/tmp")
  ].filter((candidate) => typeof candidate === "string");

  const seen = new Set();
  const roots = [];

  for (const candidate of rootCandidates) {
    const canonicalPath = safeRealPath(candidate);
    if (seen.has(canonicalPath)) {
      continue;
    }

    seen.add(canonicalPath);
    roots.push({
      path: candidate,
      canonicalPath,
      exists: fs.existsSync(candidate)
    });
  }

  return roots;
}

function formatIsoTimestamp(timestampMs) {
  return new Date(timestampMs).toISOString();
}

function roundToTenths(value) {
  return Math.round(value * 10) / 10;
}

function classifyEntryKind(stat) {
  if (stat.isDirectory()) {
    return "directory";
  }

  if (stat.isFile()) {
    return "file";
  }

  if (stat.isSymbolicLink()) {
    return "symlink";
  }

  return "other";
}

function classifyArtifactFamily(name) {
  if (name.startsWith("900project-verify-")) {
    return "verify-target";
  }

  if (name.startsWith("900project-sprint")) {
    return "sprint-artifact";
  }

  if (name.startsWith("900project-review")) {
    return "review-artifact";
  }

  if (name.startsWith("900project-issue-kit")) {
    return "issue-kit";
  }

  if (name.startsWith("900project-validation-receipt")) {
    return "validation-receipt";
  }

  if (name.startsWith("900project-fixture-provenance")) {
    return "fixture-provenance";
  }

  if (name.startsWith("900project-release-")) {
    return "release-artifact";
  }

  return "other";
}

function measurePathBytes(entryPath, stat) {
  if (stat.isSymbolicLink()) {
    return stat.size;
  }

  if (stat.isFile()) {
    return stat.size;
  }

  if (!stat.isDirectory()) {
    return stat.size;
  }

  let totalBytes = 0;
  for (const childName of fs.readdirSync(entryPath)) {
    const childPath = path.join(entryPath, childName);
    const childStat = fs.lstatSync(childPath);
    totalBytes += measurePathBytes(childPath, childStat);
  }

  return totalBytes;
}

function protectedCargoTargetPaths(env) {
  if (typeof env.CARGO_TARGET_DIR !== "string" || env.CARGO_TARGET_DIR.length === 0) {
    return new Set();
  }

  const protectedPath = normalizeRootCandidate(env.CARGO_TARGET_DIR);
  return new Set([protectedPath, safeRealPath(protectedPath)]);
}

function buildEntryPolicy(entry, options, protectedPaths) {
  if (protectedPaths.has(entry.path) || protectedPaths.has(entry.canonicalPath)) {
    return {
      eligibleForDeletion: false,
      skipReason: "current-cargo-target-dir"
    };
  }

  if (!options.includeRecent && entry.ageMinutes < options.minAgeMinutes) {
    return {
      eligibleForDeletion: false,
      skipReason: "recent"
    };
  }

  return {
    eligibleForDeletion: true,
    skipReason: null
  };
}

export function collectTempArtifacts({
  env = process.env,
  nowMs = Date.now(),
  roots = discoverTempRoots({ env })
} = {}) {
  const entries = [];

  for (const root of roots) {
    if (!root.exists) {
      continue;
    }

    let rootEntries;
    try {
      rootEntries = fs.readdirSync(root.path, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const dirent of rootEntries) {
      if (!dirent.name.startsWith(TEMP_ARTIFACT_PREFIX)) {
        continue;
      }

      const entryPath = path.join(root.path, dirent.name);
      const stat = fs.lstatSync(entryPath);
      const mtimeMs = stat.mtimeMs;
      const ageMinutes = Math.max(0, (nowMs - mtimeMs) / 60000);

      entries.push({
        name: dirent.name,
        path: entryPath,
        canonicalPath: safeRealPath(entryPath),
        rootPath: root.path,
        kind: classifyEntryKind(stat),
        family: classifyArtifactFamily(dirent.name),
        bytes: measurePathBytes(entryPath, stat),
        modifiedAt: formatIsoTimestamp(mtimeMs),
        ageMinutes: roundToTenths(ageMinutes)
      });
    }
  }

  return entries.sort(
    (left, right) => right.bytes - left.bytes || left.path.localeCompare(right.path)
  );
}

function deleteEligibleEntries(entries) {
  for (const entry of entries) {
    if (!entry.eligibleForDeletion) {
      continue;
    }

    fs.rmSync(entry.path, { force: true, recursive: true });
  }
}

function parseArgs(argv) {
  const options = {
    delete: false,
    includeRecent: false,
    minAgeMinutes: DEFAULT_MIN_AGE_MINUTES
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    switch (token) {
      case "--delete":
        options.delete = true;
        break;
      case "--include-recent":
        options.includeRecent = true;
        break;
      case "--min-age-minutes": {
        const rawValue = argv[index + 1] ?? "";
        ensure(/^\d+$/.test(rawValue), "--min-age-minutes must be a non-negative integer");
        options.minAgeMinutes = Number.parseInt(rawValue, 10);
        index += 1;
        break;
      }
      default:
        fail(`Unsupported argument: ${token}`);
    }
  }

  return options;
}

function buildSummary(entries) {
  return entries.reduce(
    (summary, entry) => {
      summary.discoveredCount += 1;
      summary.discoveredBytes += entry.bytes;

      if (entry.eligibleForDeletion) {
        summary.eligibleCount += 1;
        summary.eligibleBytes += entry.bytes;
      }

      if (entry.action === "deleted") {
        summary.deletedCount += 1;
        summary.deletedBytes += entry.bytes;
      }

      if (entry.skipReason === "recent") {
        summary.skippedRecentCount += 1;
      }

      if (entry.skipReason === "current-cargo-target-dir") {
        summary.skippedProtectedCount += 1;
      }

      return summary;
    },
    {
      discoveredCount: 0,
      discoveredBytes: 0,
      eligibleCount: 0,
      eligibleBytes: 0,
      deletedCount: 0,
      deletedBytes: 0,
      skippedRecentCount: 0,
      skippedProtectedCount: 0
    }
  );
}

export function runTempArtifactHygieneCommand({
  repoRoot = process.cwd(),
  argv = process.argv.slice(2),
  env = process.env,
  nowMs = Date.now(),
  roots = discoverTempRoots({ env })
} = {}) {
  const options = parseArgs(argv);
  const protectedPaths = protectedCargoTargetPaths(env);
  const rawEntries = collectTempArtifacts({ env, nowMs, roots });
  const entries = rawEntries.map((entry) => {
    const policy = buildEntryPolicy(entry, options, protectedPaths);
    return {
      ...entry,
      eligibleForDeletion: policy.eligibleForDeletion,
      skipReason: policy.skipReason,
      action: options.delete && policy.eligibleForDeletion ? "deleted" : "retained"
    };
  });

  if (options.delete) {
    deleteEligibleEntries(entries);
  }

  return {
    status: "ok",
    repoRoot,
    mode: options.delete ? "delete" : "report",
    policy: {
      artifactPrefix: TEMP_ARTIFACT_PREFIX,
      minAgeMinutes: options.minAgeMinutes,
      includeRecent: options.includeRecent,
      protectedEnvVar: "CARGO_TARGET_DIR",
      verifyKeepEnvVar: VERIFY_KEEP_CARGO_TARGET_DIR_ENV_VAR,
      autoCleanupBoundary:
        "verify-local.sh auto-removes only the target dir it created itself; explicitly supplied CARGO_TARGET_DIR values are never removed automatically."
    },
    roots: roots.map((root) => ({
      path: root.path,
      canonicalPath: root.canonicalPath,
      exists: root.exists
    })),
    summary: buildSummary(entries),
    entries
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = runTempArtifactHygieneCommand();
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.log(
      JSON.stringify(
        {
          status: "failed",
          message: error instanceof Error ? error.message : String(error)
        },
        null,
        2
      )
    );
    process.exit(1);
  }
}
