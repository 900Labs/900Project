import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";

import {
  DEFAULT_MIN_AGE_MINUTES,
  runTempArtifactHygieneCommand
} from "./temp-artifact-hygiene.js";

function writeSizedFile(filePath, byteCount) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, "x".repeat(byteCount));
}

function createArtifact(rootPath, name, byteCount, ageMinutes) {
  const artifactPath = path.join(rootPath, name);
  writeSizedFile(path.join(artifactPath, "payload.bin"), byteCount);
  const timestamp = Date.now() - ageMinutes * 60 * 1000;
  fs.utimesSync(artifactPath, timestamp / 1000, timestamp / 1000);
  fs.utimesSync(path.join(artifactPath, "payload.bin"), timestamp / 1000, timestamp / 1000);
  return artifactPath;
}

test("report mode classifies stale and recent repo temp artifacts", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-temp-hygiene-report-"));
  const staleArtifact = createArtifact(root, "900project-verify-stale", 128, 120);
  createArtifact(root, "900project-verify-recent", 64, 1);

  const result = runTempArtifactHygieneCommand({
    argv: [],
    env: {
      ...process.env,
      MAINTAINER_TEMP_HYGIENE_ROOTS: root,
      TMPDIR: root
    },
    roots: [{ path: root, canonicalPath: root, exists: true }]
  });

  assert.equal(result.status, "ok");
  assert.equal(result.mode, "report");
  assert.equal(result.summary.discoveredCount, 2);
  assert.equal(result.summary.eligibleCount, 1);
  assert.equal(result.summary.deletedCount, 0);
  assert.equal(result.summary.skippedRecentCount, 1);
  assert.ok(
    result.entries.some(
      (entry) =>
        entry.path === staleArtifact &&
        entry.eligibleForDeletion === true &&
        entry.family === "verify-target"
    )
  );
});

test("delete mode removes only stale artifacts and preserves the protected cargo target dir", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-temp-hygiene-delete-"));
  const staleArtifact = createArtifact(root, "900project-sprint-stale", 128, 60);
  const protectedArtifact = createArtifact(root, "900project-verify-protected", 64, 60);

  const result = runTempArtifactHygieneCommand({
    argv: ["--delete"],
    env: {
      ...process.env,
      MAINTAINER_TEMP_HYGIENE_ROOTS: root,
      TMPDIR: root,
      CARGO_TARGET_DIR: protectedArtifact
    },
    roots: [{ path: root, canonicalPath: root, exists: true }]
  });

  assert.equal(result.status, "ok");
  assert.equal(result.mode, "delete");
  assert.equal(result.summary.discoveredCount, 2);
  assert.equal(result.summary.deletedCount, 1);
  assert.equal(result.summary.skippedProtectedCount, 1);
  assert.equal(fs.existsSync(staleArtifact), false);
  assert.equal(fs.existsSync(protectedArtifact), true);
});

test("delete mode can include recent artifacts explicitly", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-temp-hygiene-recent-"));
  const recentArtifact = createArtifact(root, "900project-review-recent", 128, 1);

  const result = runTempArtifactHygieneCommand({
    argv: ["--delete", "--include-recent", "--min-age-minutes", "0"],
    env: {
      ...process.env,
      MAINTAINER_TEMP_HYGIENE_ROOTS: root,
      TMPDIR: root
    },
    roots: [{ path: root, canonicalPath: root, exists: true }]
  });

  assert.equal(result.status, "ok");
  assert.equal(result.summary.deletedCount, 1);
  assert.equal(fs.existsSync(recentArtifact), false);
});

test("CLI prints a machine-readable report for test roots", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "900project-temp-hygiene-cli-"));
  const artifactPath = createArtifact(
    root,
    "900project-verify-cli",
    128,
    DEFAULT_MIN_AGE_MINUTES + 5
  );

  const output = execFileSync(process.execPath, ["scripts/maintainers/temp-artifact-hygiene.js"], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      MAINTAINER_TEMP_HYGIENE_ROOTS: root,
      TMPDIR: root
    }
  });
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "ok");
  assert.equal(parsed.mode, "report");
  assert.ok(parsed.summary.discoveredCount >= 1);
  assert.ok(Array.isArray(parsed.entries));
  assert.ok(
    parsed.entries.some(
      (entry) =>
        entry.path === artifactPath &&
        entry.family === "verify-target" &&
        entry.eligibleForDeletion === true
    )
  );
});
