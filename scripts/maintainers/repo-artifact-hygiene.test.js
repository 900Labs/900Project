import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";

import { runRepoArtifactHygieneCommand } from "./repo-artifact-hygiene.js";

function writeSizedFile(filePath, byteCount) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, "x".repeat(byteCount));
}

function createRepoArtifact(rootPath, relativePath, byteCount) {
  const absolutePath = path.join(rootPath, relativePath);
  writeSizedFile(path.join(absolutePath, "payload.bin"), byteCount);
  return absolutePath;
}

test("report mode classifies managed repo artifact families and tracked-content boundaries", () => {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-artifact-hygiene-report-"));
  createRepoArtifact(repoRoot, path.join("artifacts", "transfer-fixtures"), 128);
  createRepoArtifact(repoRoot, "release-publish", 64);
  createRepoArtifact(repoRoot, ".tmp-release-witness-test", 32);

  const result = runRepoArtifactHygieneCommand({
    repoRoot,
    argv: [],
    trackedContentPredicate(relativePath) {
      return relativePath === "release-publish";
    }
  });

  assert.equal(result.status, "ok");
  assert.equal(result.mode, "report");
  assert.equal(result.summary.discoveredCount, 3);
  assert.equal(result.summary.eligibleCount, 2);
  assert.equal(result.summary.skippedTrackedCount, 1);
  assert.ok(
    result.entries.some(
      (entry) =>
        entry.relativePath === path.join("artifacts", "transfer-fixtures") &&
        entry.family === "transfer-fixtures" &&
        entry.eligibleForDeletion === true
    )
  );
  assert.ok(
    result.entries.some(
      (entry) =>
        entry.relativePath === "release-publish" &&
        entry.family === "release-publish" &&
        entry.skipReason === "tracked-content"
    )
  );
  assert.ok(
    result.entries.some(
      (entry) =>
        entry.relativePath === ".tmp-release-witness-test" &&
        entry.family === "release-witness-test-temp"
    )
  );
});

test("delete mode removes only eligible repo artifacts", () => {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-artifact-hygiene-delete-"));
  const deletablePath = createRepoArtifact(
    repoRoot,
    path.join("artifacts", "validation-receipts"),
    128
  );
  const protectedPath = createRepoArtifact(repoRoot, "release-witness", 64);

  const result = runRepoArtifactHygieneCommand({
    repoRoot,
    argv: ["--delete"],
    trackedContentPredicate(relativePath) {
      return relativePath === "release-witness";
    }
  });

  assert.equal(result.status, "ok");
  assert.equal(result.mode, "delete");
  assert.equal(result.summary.discoveredCount, 2);
  assert.equal(result.summary.deletedCount, 1);
  assert.equal(result.summary.skippedTrackedCount, 1);
  assert.equal(fs.existsSync(deletablePath), false);
  assert.equal(fs.existsSync(protectedPath), true);
});

test("CLI prints a machine-readable report for repo-root generated artifacts", () => {
  const repoRoot = process.cwd();
  const artifactPath = fs.mkdtempSync(path.join(repoRoot, ".tmp-release-witness-cli-"));

  try {
    writeSizedFile(path.join(artifactPath, "payload.bin"), 128);

    const output = execFileSync(process.execPath, ["scripts/maintainers/repo-artifact-hygiene.js"], {
      cwd: repoRoot,
      encoding: "utf8"
    });
    const parsed = JSON.parse(output);

    assert.equal(parsed.status, "ok");
    assert.equal(parsed.mode, "report");
    assert.ok(
      parsed.entries.some(
        (entry) =>
          entry.relativePath === path.basename(artifactPath) &&
          entry.family === "release-witness-test-temp"
      )
    );
  } finally {
    fs.rmSync(artifactPath, { force: true, recursive: true });
  }
});
