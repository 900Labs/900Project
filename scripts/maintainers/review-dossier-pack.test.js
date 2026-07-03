import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  REVIEW_DOSSIER_FILE_NAME,
  REVIEW_DOSSIER_SUMMARY_FILE_NAME,
  REVIEW_DOSSIER_PACK_FORMAT_VERSION,
  writePublicReviewDossier
} from "./review-dossier-pack.js";

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function createDossierFixtureRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "review-dossier-pack-"));
  const validationReceiptPath = path.join(root, "inputs", "validation-receipt.json");
  const provenanceLedgerPath = path.join(root, "inputs", "fixture-provenance-ledger.json");
  const issueKitDir = path.join(root, "issue-kit");
  const releaseWitnessDir = path.join(root, "release-witness");
  const recoveryIncidentRoot = path.join(root, "recovery-incident-fixtures");
  const outputDir = path.join(root, "review-dossier");

  writeJson(validationReceiptPath, {
    format_version: 1,
    receipt_type: "validation-receipt",
    profile: {
      id: "closeout"
    }
  });
  writeJson(provenanceLedgerPath, {
    format_version: 1,
    ledger_type: "fixture-provenance-ledger",
    families: [
      {
        id: "transfer-fixtures",
        title: "Transfer fixture library",
        provenance_classification: "synthetic",
        owner_commands: ["npm run fixtures:transfer:smoke"],
        canonical_docs: ["docs/process/transfer-fixtures.md"],
        artifacts: [
          {
            workspace_relative_path: "artifacts/transfer-fixtures/catalog.json",
            available: true
          },
          {
            workspace_relative_path: "artifacts/transfer-fixtures/missing.json",
            available: false
          }
        ]
      }
    ]
  });

  writeJson(path.join(issueKitDir, "issue-reproduction-kit.json"), {
    format_version: 1,
    kit_kind: "issue-reproduction-kit",
    public_safe_contract: true,
    requested_repo_evidence_categories: ["transfer-fixtures", "compatibility"],
    repo_evidence: [
      {
        id: "transfer_fixture_catalog",
        status: "copied"
      }
    ]
  });
  fs.mkdirSync(path.join(issueKitDir, "evidence", "support-bundle"), {
    recursive: true
  });
  fs.writeFileSync(path.join(issueKitDir, "issue-summary.md"), "# Issue\n");
  fs.writeFileSync(
    path.join(issueKitDir, "evidence", "support-bundle", "support-bundle.json"),
    "{}\n"
  );

  writeJson(path.join(releaseWitnessDir, "release-witness.json"), {
    format_version: 1,
    public_safe: true,
    status: "ok",
    copied_local_evidence_count: 2,
    missing_local_evidence_count: 0
  });
  fs.mkdirSync(path.join(releaseWitnessDir, "evidence", "release-boundary"), {
    recursive: true
  });
  fs.writeFileSync(
    path.join(
      releaseWitnessDir,
      "evidence",
      "release-boundary",
      "release-boundary-regressions.json"
    ),
    "{}\n"
  );

  writeJson(path.join(recoveryIncidentRoot, "report.json"), {
    format_version: 1,
    classifications: {
      recoverable: 1
    },
    incident_count: 1,
    incidents: [
      {
        scenario_id: "recoverable-roundtrip",
        incident_relative_path: "incidents/recoverable-roundtrip.json"
      }
    ]
  });
  writeJson(
    path.join(recoveryIncidentRoot, "incidents", "recoverable-roundtrip.json"),
    {
      scenario_id: "recoverable-roundtrip"
    }
  );

  writeJson(path.join(root, "artifacts", "compatibility-matrix", "report.json"), {
    schema_versions: [1, 2, 3]
  });
  writeJson(path.join(root, "artifacts", "performance-gates", "report.json"), {
    thresholds: {
      cold_start_ms: 1000
    }
  });
  writeJson(path.join(root, "artifacts", "transfer-fixtures", "catalog.json"), {
    scenarios: ["roundtrip"]
  });

  return {
    root,
    validationReceiptPath,
    provenanceLedgerPath,
    issueKitDir,
    releaseWitnessDir,
    recoveryIncidentRoot,
    outputDir
  };
}

test("writePublicReviewDossier copies issue-kit, release, recovery, validation, and repo evidence", () => {
  const fixture = createDossierFixtureRoot();

  const result = writePublicReviewDossier({
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    issueKitDir: fixture.issueKitDir,
    releaseWitnessDir: fixture.releaseWitnessDir,
    recoveryIncidentRoot: fixture.recoveryIncidentRoot,
    outputDir: fixture.outputDir
  });

  assert.equal(result.status, "ok");
  assert.equal(result.format_version, REVIEW_DOSSIER_PACK_FORMAT_VERSION);
  assert.ok(fs.existsSync(path.join(fixture.outputDir, REVIEW_DOSSIER_FILE_NAME)));
  assert.ok(fs.existsSync(path.join(fixture.outputDir, REVIEW_DOSSIER_SUMMARY_FILE_NAME)));
  assert.equal(result.dossier.validation_profile_id, "closeout");
  assert.equal(result.dossier.context.kind, "issue-kit");
  assert.deepEqual(result.dossier.context.issue_kit.requested_repo_evidence_categories, [
    "transfer-fixtures",
    "compatibility"
  ]);
  assert.equal(result.dossier.repo.branch, null);
  assert.equal(result.dossier.repo.commit, null);
  assert.equal(result.dossier.linked_source_path_count, 2);
  assert.ok(
    result.dossier.evidence_entries.some(
      (entry) => entry.id === "issue_kit" && entry.status === "copied"
    )
  );
  assert.ok(
    result.dossier.evidence_entries.some(
      (entry) => entry.id === "release_witness" && entry.status === "copied"
    )
  );
  assert.ok(
    result.dossier.evidence_entries.some(
      (entry) => entry.id === "recovery_incident_pack" && entry.status === "copied"
    )
  );
  assert.ok(
    result.dossier.evidence_entries.some(
      (entry) => entry.id === "compatibility_report" && entry.status === "copied"
    )
  );
  assert.ok(
    result.dossier.evidence_entries.some(
      (entry) => entry.id === "performance_report" && entry.status === "copied"
    )
  );
});

test("writePublicReviewDossier can use a fixture-family context and reports unavailable family artifacts", () => {
  const fixture = createDossierFixtureRoot();

  const result = writePublicReviewDossier({
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    fixtureFamilyId: "transfer-fixtures",
    outputDir: fixture.outputDir
  });

  assert.equal(result.status, "warning");
  assert.equal(result.dossier.context.kind, "fixture-family");
  assert.equal(result.dossier.context.family.id, "transfer-fixtures");
  assert.ok(
    result.dossier.evidence_entries.some(
      (entry) =>
        entry.family_id === "transfer-fixtures" &&
        entry.status === "copied" &&
        entry.source_workspace_relative_path === "artifacts/transfer-fixtures/catalog.json"
    )
  );
  assert.ok(
    result.dossier.evidence_entries.some(
      (entry) =>
        entry.family_id === "transfer-fixtures" &&
        entry.status === "missing" &&
        entry.source_workspace_relative_path === "artifacts/transfer-fixtures/missing.json"
    )
  );
  assert.ok(
    result.dossier.evidence_entries.some(
      (entry) => entry.id === "release_witness" && entry.status === "not_applicable"
    )
  );
  assert.equal(result.dossier.linked_source_path_count, 3);
});

test("writePublicReviewDossier requires exactly one primary context", () => {
  const fixture = createDossierFixtureRoot();

  assert.throws(
    () =>
      writePublicReviewDossier({
        repoRoot: fixture.root,
        validationReceiptPath: fixture.validationReceiptPath,
        provenanceLedgerPath: fixture.provenanceLedgerPath,
        outputDir: fixture.outputDir
      }),
    /Exactly one of --issue-kit-dir or --fixture-family is required/
  );
});

test("writePublicReviewDossier rejects invalid validation receipts", () => {
  const fixture = createDossierFixtureRoot();
  writeJson(fixture.validationReceiptPath, {
    format_version: 1,
    receipt_type: "wrong-type"
  });

  assert.throws(
    () =>
      writePublicReviewDossier({
        repoRoot: fixture.root,
        validationReceiptPath: fixture.validationReceiptPath,
        provenanceLedgerPath: fixture.provenanceLedgerPath,
        issueKitDir: fixture.issueKitDir,
        outputDir: fixture.outputDir
      }),
    /Unsupported validation receipt type/
  );
});

test("review dossier CLI writes a dossier from flag-based inputs", () => {
  const fixture = createDossierFixtureRoot();
  const scriptPath = path.join(process.cwd(), "scripts", "maintainers", "review-dossier-pack.js");

  const output = execFileSync(
    process.execPath,
    [
      scriptPath,
      "--validation-receipt",
      fixture.validationReceiptPath,
      "--provenance-ledger",
      fixture.provenanceLedgerPath,
      "--issue-kit-dir",
      fixture.issueKitDir,
      "--output-dir",
      fixture.outputDir
    ],
    {
      cwd: fixture.root,
      encoding: "utf8"
    }
  );

  assert.match(output, /Wrote public review dossier/);
  assert.ok(fs.existsSync(path.join(fixture.outputDir, REVIEW_DOSSIER_FILE_NAME)));
});
