import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildIssueReproductionKit,
  runIssueReproductionKitCommand
} from "./issue-reproduction-kit.js";

const ISSUE_REPRODUCTION_KIT_SCRIPT_PATH = fileURLToPath(
  new URL("./issue-reproduction-kit.js", import.meta.url)
);

function sha256Text(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function createFixtureRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "issue-reproduction-kit-"));
  const releaseLedgerPath = path.join(root, "release-publish", "release-evidence-ledger.json");
  const transferCatalogPath = path.join(root, "artifacts", "transfer-fixtures", "catalog.json");
  const compatibilityReportPath = path.join(
    root,
    "artifacts",
    "compatibility-matrix",
    "report.json"
  );
  const supportBundlePath = path.join(root, "fixtures", "sample.support-bundle.json");

  const releaseLedger = {
    release_tag: "v0.1.0",
    variants: ["linux", "macos"]
  };
  const transferCatalog = {
    generated_at: "2026-07-03T00:00:00.000Z",
    scenarios: [{ id: "round-trip" }, { id: "attachment-conflict" }]
  };
  const compatibilityReport = {
    status: "ok",
    supported_workspace_schema_versions: [1, 2, 3]
  };

  writeJson(releaseLedgerPath, releaseLedger);
  writeJson(transferCatalogPath, transferCatalog);
  writeJson(compatibilityReportPath, compatibilityReport);

  const releaseLedgerText = fs.readFileSync(releaseLedgerPath, "utf8");
  const transferCatalogText = fs.readFileSync(transferCatalogPath, "utf8");

  const supportBundle = {
    format_version: 1,
    app: {
      version: "0.1.0",
      platform: "darwin",
      arch: "aarch64",
      updater: {
        enabled: false,
        current_version: "0.1.0",
        platform: "darwin-aarch64",
        disabled_reason: null
      }
    },
    workspace: {
      encrypted: true,
      lock_enabled: true,
      lock_session_locked: false,
      total_projects: 3,
      active_projects: 2,
      total_tasks: 14,
      overdue_tasks: 1
    },
    settings: {
      total_settings: 2,
      included_settings: [{ key: "locale", value: "en" }],
      redacted_keys: ["app_lock.pin_hash"]
    },
    repo_evidence: {
      release_evidence_ledger: {
        available: true,
        workspace_relative_path: "release-publish/release-evidence-ledger.json",
        size_bytes: Buffer.byteLength(releaseLedgerText),
        sha256: sha256Text(releaseLedgerText),
        facts: [{ key: "release_tag", value: "v0.1.0" }]
      },
      transfer_fixture_catalog: {
        available: true,
        workspace_relative_path: "artifacts/transfer-fixtures/catalog.json",
        size_bytes: Buffer.byteLength(transferCatalogText),
        sha256: sha256Text(transferCatalogText),
        facts: [{ key: "scenario_count", value: "2" }]
      },
      performance_report: {
        available: false,
        workspace_relative_path: "artifacts/performance-gates/report.json",
        size_bytes: null,
        sha256: null,
        facts: [{ key: "status", value: "missing" }]
      }
    },
    diagnostics: [
      {
        source: "performance_report",
        level: "warning",
        code: "missing",
        message: "Repo-owned support evidence is not available at artifacts/performance-gates/report.json."
      }
    ],
    redactions: [
      "absolute_workspace_paths",
      "workspace_rows",
      "attachment_blobs",
      "pin_hashes"
    ]
  };

  writeJson(supportBundlePath, supportBundle);

  return {
    root,
    outputDir: path.join(root, "issue-kit-output"),
    supportBundlePath
  };
}

test("buildIssueReproductionKit writes a public-safe kit and summary", () => {
  const fixture = createFixtureRepo();
  const result = buildIssueReproductionKit({
    repoRoot: fixture.root,
    supportBundlePath: fixture.supportBundlePath,
    outputDir: fixture.outputDir,
    includeCategories: [
      "transfer-fixtures",
      "compatibility",
      "performance",
      "release-evidence"
    ]
  });

  assert.equal(result.status, "ok");
  assert.deepEqual(result.requested_repo_evidence_categories, [
    "transfer-fixtures",
    "compatibility",
    "performance",
    "release-evidence"
  ]);
  assert.equal(result.copied_repo_evidence_count, 3);
  assert.equal(result.missing_repo_evidence_count, 1);
  assert.equal(result.skipped_repo_evidence_count, 0);

  const kit = JSON.parse(
    fs.readFileSync(path.join(fixture.outputDir, "issue-reproduction-kit.json"), "utf8")
  );
  const summary = fs.readFileSync(path.join(fixture.outputDir, "issue-summary.md"), "utf8");

  assert.equal(kit.format_version, 1);
  assert.equal(kit.support_bundle.app.version, "0.1.0");
  assert.equal(
    kit.support_bundle.copied_output_relative_path,
    "evidence/support-bundle/support-bundle.json"
  );
  assert.ok(
    kit.repo_evidence.some(
      (record) =>
        record.id === "compatibility_report" &&
        record.category === "compatibility" &&
        record.status === "copied" &&
        record.copied_output_relative_path ===
          "evidence/artifacts/compatibility-matrix/report.json"
    )
  );
  assert.ok(
    kit.repo_evidence.some(
      (record) =>
        record.id === "performance_report" &&
        record.status === "missing" &&
        /marked this evidence unavailable/.test(record.missing_reason)
    )
  );
  assert.match(summary, /Machine-readable issue kit: `issue-reproduction-kit\.json`/);
  assert.match(summary, /Requested Repo Evidence Categories/);
  assert.match(summary, /`transfer-fixtures`/);
  assert.match(summary, /artifacts\/compatibility-matrix\/report\.json/);
  assert.match(summary, /artifacts\/performance-gates\/report\.json/);
  assert.match(summary, /not a backup, not an import\/export artifact/);
  assert.ok(!summary.includes(fixture.root));
  assert.ok(!JSON.stringify(kit).includes(fixture.root));
});

test("buildIssueReproductionKit defaults to transfer-fixture and compatibility evidence only", () => {
  const fixture = createFixtureRepo();
  const result = buildIssueReproductionKit({
    repoRoot: fixture.root,
    supportBundlePath: fixture.supportBundlePath,
    outputDir: fixture.outputDir
  });

  assert.deepEqual(result.requested_repo_evidence_categories, [
    "transfer-fixtures",
    "compatibility"
  ]);
  assert.equal(result.copied_repo_evidence_count, 2);
  assert.equal(result.missing_repo_evidence_count, 0);
  assert.equal(result.skipped_repo_evidence_count, 2);
  assert.ok(
    result.skipped_repo_evidence.some(
      (record) =>
        record.id === "release_evidence_ledger" &&
        record.category === "release-evidence"
    )
  );
  assert.ok(
    result.skipped_repo_evidence.some(
      (record) =>
        record.id === "performance_report" && record.category === "performance"
    )
  );
});

test("buildIssueReproductionKit reuses an output directory without leaking stale evidence", () => {
  const fixture = createFixtureRepo();
  const keepPath = path.join(fixture.outputDir, "keep.txt");

  buildIssueReproductionKit({
    repoRoot: fixture.root,
    supportBundlePath: fixture.supportBundlePath,
    outputDir: fixture.outputDir,
    includeCategories: "all"
  });
  fs.writeFileSync(keepPath, "keep\n");

  const result = buildIssueReproductionKit({
    repoRoot: fixture.root,
    supportBundlePath: fixture.supportBundlePath,
    outputDir: fixture.outputDir
  });

  assert.deepEqual(result.requested_repo_evidence_categories, [
    "transfer-fixtures",
    "compatibility"
  ]);
  assert.equal(fs.existsSync(keepPath), false);
  assert.ok(
    !fs.existsSync(
      path.join(fixture.outputDir, "evidence", "release-publish", "release-evidence-ledger.json")
    )
  );
  assert.ok(
    !fs.existsSync(
      path.join(
        fixture.outputDir,
        "evidence",
        "artifacts",
        "performance-gates",
        "report.json"
      )
    )
  );
});

test("buildIssueReproductionKit emits deterministic JSON for the same input state", () => {
  const fixture = createFixtureRepo();
  const outputDirA = path.join(fixture.root, "issue-kit-a");
  const outputDirB = path.join(fixture.root, "issue-kit-b");

  buildIssueReproductionKit({
    repoRoot: fixture.root,
    supportBundlePath: fixture.supportBundlePath,
    outputDir: outputDirA
  });
  buildIssueReproductionKit({
    repoRoot: fixture.root,
    supportBundlePath: fixture.supportBundlePath,
    outputDir: outputDirB
  });

  const manifestA = fs.readFileSync(path.join(outputDirA, "issue-reproduction-kit.json"), "utf8");
  const manifestB = fs.readFileSync(path.join(outputDirB, "issue-reproduction-kit.json"), "utf8");

  assert.equal(manifestA, manifestB);
});

test("issue reproduction kit CLI prints a machine-readable ok report", () => {
  const fixture = createFixtureRepo();
  const output = execFileSync(
    process.execPath,
    [
      ISSUE_REPRODUCTION_KIT_SCRIPT_PATH,
      "--support-bundle",
      fixture.supportBundlePath,
      "--output-dir",
      fixture.outputDir,
      "--include",
      "release-evidence,transfer-fixtures"
    ],
    {
      cwd: fixture.root,
      encoding: "utf8"
    }
  );
  const parsed = JSON.parse(output);

  assert.equal(parsed.status, "ok");
  assert.deepEqual(parsed.requested_repo_evidence_categories, [
    "transfer-fixtures",
    "release-evidence"
  ]);
  assert.equal(parsed.output_files.issue_reproduction_kit, "issue-reproduction-kit.json");
  assert.ok(
    parsed.copied_repo_evidence.some((record) => record.id === "release_evidence_ledger")
  );
  assert.equal(parsed.skipped_repo_evidence_count, 2);
});

test("runIssueReproductionKitCommand returns a machine-readable failure report", () => {
  const fixture = createFixtureRepo();
  const result = runIssueReproductionKitCommand({
    repoRoot: fixture.root,
    supportBundlePath: path.join(fixture.root, "missing.support-bundle.json"),
    outputDir: fixture.outputDir
  });

  assert.equal(result.status, "failed");
  assert.match(result.message, /Support bundle not found/);
});

test("runIssueReproductionKitCommand rejects malformed support-bundle payloads", () => {
  const fixture = createFixtureRepo();
  const invalidSupportBundlePath = path.join(fixture.root, "fixtures", "invalid.support-bundle.json");
  writeJson(invalidSupportBundlePath, { format_version: 1 });

  const result = runIssueReproductionKitCommand({
    repoRoot: fixture.root,
    supportBundlePath: invalidSupportBundlePath,
    outputDir: fixture.outputDir
  });

  assert.equal(result.status, "failed");
  assert.match(result.message, /app summary is required/i);
});

test("runIssueReproductionKitCommand rejects unsupported evidence categories", () => {
  const fixture = createFixtureRepo();
  const result = runIssueReproductionKitCommand({
    repoRoot: fixture.root,
    supportBundlePath: fixture.supportBundlePath,
    outputDir: fixture.outputDir,
    includeCategories: "release-evidence,secrets"
  });

  assert.equal(result.status, "failed");
  assert.match(result.message, /Unsupported evidence categories/);
});

test("issue kit rejects secret extras and absolute paths while preserving prior output", () => {
  const fixture = createFixtureRepo();
  buildIssueReproductionKit({
    repoRoot: fixture.root,
    supportBundlePath: fixture.supportBundlePath,
    outputDir: fixture.outputDir
  });
  const priorManifestPath = path.join(fixture.outputDir, "issue-reproduction-kit.json");
  const priorManifest = fs.readFileSync(priorManifestPath, "utf8");
  const supportBundle = JSON.parse(fs.readFileSync(fixture.supportBundlePath, "utf8"));
  supportBundle.api_secret = "super-secret-value";
  writeJson(fixture.supportBundlePath, supportBundle);
  assert.throws(
    () =>
      buildIssueReproductionKit({
        repoRoot: fixture.root,
        supportBundlePath: fixture.supportBundlePath,
        outputDir: fixture.outputDir
      }),
    /unexpected keys: api_secret/
  );
  assert.equal(fs.readFileSync(priorManifestPath, "utf8"), priorManifest);

  delete supportBundle.api_secret;
  supportBundle.diagnostics[0].message = "Read private state from /Users/alice/workspace.sqlite";
  writeJson(fixture.supportBundlePath, supportBundle);
  assert.throws(
    () =>
      buildIssueReproductionKit({
        repoRoot: fixture.root,
        supportBundlePath: fixture.supportBundlePath,
        outputDir: fixture.outputDir
      }),
    /absolute filesystem path/
  );
  assert.equal(fs.readFileSync(priorManifestPath, "utf8"), priorManifest);
  assert.equal(
    fs.readFileSync(
      path.join(fixture.outputDir, "evidence", "support-bundle", "support-bundle.json"),
      "utf8"
    ).includes("super-secret-value"),
    false
  );
});

test("issue kit rejects nested object and array values in normalized scalar fields", () => {
  for (const mutate of [
    (bundle) => {
      bundle.app.version = { customerEmail: "alice@example.com" };
    },
    (bundle) => {
      bundle.workspace.total_projects = [{ customerName: "Private Co" }];
    }
  ]) {
    const fixture = createFixtureRepo();
    const supportBundle = JSON.parse(fs.readFileSync(fixture.supportBundlePath, "utf8"));
    mutate(supportBundle);
    writeJson(fixture.supportBundlePath, supportBundle);
    assert.throws(
      () =>
        buildIssueReproductionKit({
          repoRoot: fixture.root,
          supportBundlePath: fixture.supportBundlePath,
          outputDir: fixture.outputDir
        }),
      /must be a string|must be a nonnegative integer/
    );
    assert.equal(fs.existsSync(fixture.outputDir), false);
  }
});

test("issue kit rejects symlinked inputs, symlinked output parents, and input-output overlap", () => {
  const fixture = createFixtureRepo();
  const originalSupportBundle = fs.readFileSync(fixture.supportBundlePath, "utf8");
  const outsideSentinel = path.join(fixture.root, "outside-sentinel.json");
  writeJson(outsideSentinel, { value: "unchanged" });
  fs.rmSync(fixture.supportBundlePath);
  fs.symlinkSync(outsideSentinel, fixture.supportBundlePath);
  assert.throws(
    () =>
      buildIssueReproductionKit({
        repoRoot: fixture.root,
        supportBundlePath: fixture.supportBundlePath,
        outputDir: fixture.outputDir
      }),
    /symlink/
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(outsideSentinel, "utf8")), {
    value: "unchanged"
  });

  fs.rmSync(fixture.supportBundlePath);
  fs.writeFileSync(fixture.supportBundlePath, originalSupportBundle);
  assert.throws(
    () =>
      buildIssueReproductionKit({
        repoRoot: fixture.root,
        supportBundlePath: fixture.supportBundlePath,
        outputDir: fixture.supportBundlePath
      }),
    /must not overlap/
  );

  const realParent = path.join(fixture.root, "real-output-parent");
  const linkedParent = path.join(fixture.root, "linked-output-parent");
  fs.mkdirSync(realParent);
  fs.symlinkSync(realParent, linkedParent);
  assert.throws(
    () =>
      buildIssueReproductionKit({
        repoRoot: fixture.root,
        supportBundlePath: fixture.supportBundlePath,
        outputDir: path.join(linkedParent, "kit")
      }),
    /symlink/
  );
  assert.equal(fs.existsSync(path.join(realParent, "kit")), false);
});
