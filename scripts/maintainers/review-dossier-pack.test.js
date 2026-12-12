import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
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
import { buildRecoveryIncidentFixturePack } from "./recovery-incident-fixtures.js";
import { buildStagedDownloadsFixture } from "../release/release-test-fixtures.js";
import { prepareReleasePublishDirectory } from "../release/release-publish-assets.js";
import { writeReleaseEvidenceLedger } from "../release/release-evidence-ledger.js";
import { writeReleaseWitnessPack } from "../release/release-witness-pack.js";

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function inventoryEntry(root, relativePath) {
  const absolutePath = path.join(root, relativePath);
  return {
    output_relative_path: relativePath.split(path.sep).join("/"),
    size_bytes: fs.lstatSync(absolutePath).size,
    sha256: crypto.createHash("sha256").update(fs.readFileSync(absolutePath)).digest("hex")
  };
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
            workspace_relative_path: "artifacts/transfer-fixtures",
            available: true,
            kind: "directory"
          },
          {
            workspace_relative_path: "artifacts/transfer-fixtures/catalog.json",
            available: true,
            kind: "file"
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
  writeJson(
    path.join(issueKitDir, "evidence", "artifacts", "transfer-fixtures", "catalog.json"),
    { scenarios: ["roundtrip"] }
  );
  const issueManifestPath = path.join(issueKitDir, "issue-reproduction-kit.json");
  const issueManifest = JSON.parse(fs.readFileSync(issueManifestPath, "utf8"));
  issueManifest.managed_inventory = [
    inventoryEntry(issueKitDir, "issue-summary.md"),
    inventoryEntry(issueKitDir, path.join("evidence", "support-bundle", "support-bundle.json")),
    inventoryEntry(
      issueKitDir,
      path.join("evidence", "artifacts", "transfer-fixtures", "catalog.json")
    )
  ];
  const copiedCatalog = issueManifest.managed_inventory.find((entry) =>
    entry.output_relative_path.endsWith("transfer-fixtures/catalog.json")
  );
  issueManifest.repo_evidence[0].copied_output_relative_path = copiedCatalog.output_relative_path;
  issueManifest.repo_evidence[0].copied_size_bytes = copiedCatalog.size_bytes;
  issueManifest.repo_evidence[0].copied_sha256 = copiedCatalog.sha256;
  writeJson(issueManifestPath, issueManifest);

  writeJson(path.join(releaseWitnessDir, "release-witness.json"), {
    format_version: 1,
    public_safe: true,
    status: "ok",
    release_tag: "v0.1.0",
    copied_local_evidence_count: 1,
    missing_local_evidence_count: 0,
    not_applicable_local_evidence_count: 0,
    copied_external_evidence_count: 0,
    not_provided_external_evidence_count: 0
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
  const witnessManifestPath = path.join(releaseWitnessDir, "release-witness.json");
  const witnessManifest = JSON.parse(fs.readFileSync(witnessManifestPath, "utf8"));
  witnessManifest.managed_inventory = [
    inventoryEntry(
      releaseWitnessDir,
      path.join("evidence", "release-boundary", "release-boundary-regressions.json")
    )
  ];
  witnessManifest.local_evidence = [
    {
      id: "release_boundary_report",
      status: "copied",
      copied_output_relative_path: witnessManifest.managed_inventory[0].output_relative_path,
      copied_size_bytes: witnessManifest.managed_inventory[0].size_bytes,
      copied_sha256: witnessManifest.managed_inventory[0].sha256,
      notes: []
    }
  ];
  witnessManifest.external_evidence = [];
  witnessManifest.copied_local_evidence_count = 1;
  writeJson(witnessManifestPath, witnessManifest);

  const recoveryScenarios = [
    ["recoverable-roundtrip", "recoverable"],
    ["blocked-missing-backup", "blocked"],
    ["manual-integrity-review", "manual_intervention_required"]
  ];
  const recoveryIncidents = recoveryScenarios.map(([scenarioId, classification]) => {
    const incidentRelativePath = `incidents/${scenarioId}.json`;
    const title = `Fixture ${scenarioId}`;
    writeJson(path.join(recoveryIncidentRoot, incidentRelativePath), {
      format_version: 1,
      scenario_id: scenarioId,
      title,
      classification,
      details: ["public fixture"],
      steps: [{ id: "verify-fixture", status: "pass", details: [], artifact: null }]
    });
    const entry = inventoryEntry(recoveryIncidentRoot, incidentRelativePath);
    return {
      scenario_id: scenarioId,
      classification,
      title,
      incident_relative_path: incidentRelativePath,
      size_bytes: entry.size_bytes,
      sha256: entry.sha256
    };
  });
  writeJson(path.join(recoveryIncidentRoot, "report.json"), {
    format_version: 1,
    classifications: recoveryScenarios.map(([scenarioId, classification]) => ({
      classification,
      incident_count: 1,
      incidents: [
        {
          scenario_id: scenarioId,
          incident_relative_path: `incidents/${scenarioId}.json`
        }
      ]
    })),
    incident_count: recoveryIncidents.length,
    incidents: recoveryIncidents
  });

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
      (entry) =>
        entry.id === "recovery_incident_pack" &&
        entry.notes.some((note) => note.includes("Classifications captured: recoverable"))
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

test("writePublicReviewDossier can use a maintained fixture-family context", () => {
  const fixture = createDossierFixtureRoot();

  const result = writePublicReviewDossier({
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    fixtureFamilyId: "transfer-fixtures",
    outputDir: fixture.outputDir
  });

  assert.equal(result.status, "ok");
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
      (entry) => entry.id === "release_witness" && entry.status === "not_applicable"
    )
  );
  assert.equal(result.dossier.linked_source_path_count, 4);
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

test("review dossier rejects unexpected pack files and digest drift while preserving prior output", () => {
  const fixture = createDossierFixtureRoot();
  const options = {
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    issueKitDir: fixture.issueKitDir,
    outputDir: fixture.outputDir
  };
  writePublicReviewDossier(options);
  const dossierPath = path.join(fixture.outputDir, REVIEW_DOSSIER_FILE_NAME);
  const priorDossier = fs.readFileSync(dossierPath, "utf8");
  const extraPath = path.join(fixture.issueKitDir, "evidence", "malicious-extra.json");
  writeJson(extraPath, { api_secret: "must-not-copy" });
  assert.throws(() => writePublicReviewDossier(options), /unexpected extras/);
  assert.equal(fs.readFileSync(dossierPath, "utf8"), priorDossier);
  assert.equal(fs.readFileSync(dossierPath, "utf8").includes("must-not-copy"), false);

  fs.rmSync(extraPath);
  fs.appendFileSync(path.join(fixture.issueKitDir, "issue-summary.md"), "tampered\n");
  assert.throws(() => writePublicReviewDossier(options), /digest mismatch|size mismatch/);
  assert.equal(fs.readFileSync(dossierPath, "utf8"), priorDossier);
});

test("review dossier rejects symlinked managed directories without touching outside files", () => {
  const fixture = createDossierFixtureRoot();
  const managedDirectory = path.join(
    fixture.issueKitDir,
    "evidence",
    "support-bundle"
  );
  const outsideDirectory = path.join(fixture.root, "outside-support");
  fs.renameSync(managedDirectory, outsideDirectory);
  fs.symlinkSync(outsideDirectory, managedDirectory);
  assert.throws(
    () =>
      writePublicReviewDossier({
        repoRoot: fixture.root,
        validationReceiptPath: fixture.validationReceiptPath,
        provenanceLedgerPath: fixture.provenanceLedgerPath,
        issueKitDir: fixture.issueKitDir,
        outputDir: fixture.outputDir
      }),
    /symlink/
  );
  assert.equal(
    fs.readFileSync(path.join(outsideDirectory, "support-bundle.json"), "utf8"),
    "{}\n"
  );
  assert.equal(fs.existsSync(fixture.outputDir), false);
});

test("review dossier rejects private receipt fields and forged provenance paths", () => {
  const privateReceiptFixture = createDossierFixtureRoot();
  const receipt = JSON.parse(
    fs.readFileSync(privateReceiptFixture.validationReceiptPath, "utf8")
  );
  receipt.customerEmail = "alice@example.com";
  writeJson(privateReceiptFixture.validationReceiptPath, receipt);
  assert.throws(
    () =>
      writePublicReviewDossier({
        repoRoot: privateReceiptFixture.root,
        validationReceiptPath: privateReceiptFixture.validationReceiptPath,
        provenanceLedgerPath: privateReceiptFixture.provenanceLedgerPath,
        issueKitDir: privateReceiptFixture.issueKitDir,
        outputDir: privateReceiptFixture.outputDir
      }),
    /unexpected keys: customerEmail/
  );

  const forgedFixture = createDossierFixtureRoot();
  const privatePath = path.join(forgedFixture.root, "internal-customer-record.txt");
  fs.writeFileSync(privatePath, "Private Co\n");
  const ledger = JSON.parse(fs.readFileSync(forgedFixture.provenanceLedgerPath, "utf8"));
  ledger.families[0].artifacts = [
    { workspace_relative_path: "internal-customer-record.txt", available: true }
  ];
  writeJson(forgedFixture.provenanceLedgerPath, ledger);
  assert.throws(
    () =>
      writePublicReviewDossier({
        repoRoot: forgedFixture.root,
        validationReceiptPath: forgedFixture.validationReceiptPath,
        provenanceLedgerPath: forgedFixture.provenanceLedgerPath,
        fixtureFamilyId: "transfer-fixtures",
        outputDir: forgedFixture.outputDir
      }),
    /unmaintained artifact path/
  );
  assert.equal(fs.existsSync(path.join(forgedFixture.outputDir, "internal-customer-record.txt")), false);
});

test("review dossier reconciles witness counts and recovery semantics", () => {
  const countFixture = createDossierFixtureRoot();
  const witnessPath = path.join(countFixture.releaseWitnessDir, "release-witness.json");
  const witness = JSON.parse(fs.readFileSync(witnessPath, "utf8"));
  witness.missing_local_evidence_count = 1;
  writeJson(witnessPath, witness);
  assert.throws(
    () =>
      writePublicReviewDossier({
        repoRoot: countFixture.root,
        validationReceiptPath: countFixture.validationReceiptPath,
        provenanceLedgerPath: countFixture.provenanceLedgerPath,
        issueKitDir: countFixture.issueKitDir,
        releaseWitnessDir: countFixture.releaseWitnessDir,
        recoveryIncidentRoot: countFixture.recoveryIncidentRoot,
        outputDir: countFixture.outputDir
      }),
    /missing local evidence count does not match records/
  );

  const classificationFixture = createDossierFixtureRoot();
  const reportPath = path.join(classificationFixture.recoveryIncidentRoot, "report.json");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  report.classifications[0].classification = "recoverable-ish";
  writeJson(reportPath, report);
  assert.throws(
    () =>
      writePublicReviewDossier({
        repoRoot: classificationFixture.root,
        validationReceiptPath: classificationFixture.validationReceiptPath,
        provenanceLedgerPath: classificationFixture.provenanceLedgerPath,
        issueKitDir: classificationFixture.issueKitDir,
        recoveryIncidentRoot: classificationFixture.recoveryIncidentRoot,
        outputDir: classificationFixture.outputDir
      }),
    /must contain exactly recoverable, blocked, and manual_intervention_required/
  );

  const incidentFixture = createDossierFixtureRoot();
  const incidentPath = path.join(
    incidentFixture.recoveryIncidentRoot,
    "incidents",
    "recoverable-roundtrip.json"
  );
  const incident = JSON.parse(fs.readFileSync(incidentPath, "utf8"));
  incident.classification = "blocked";
  writeJson(incidentPath, incident);
  const incidentReportPath = path.join(incidentFixture.recoveryIncidentRoot, "report.json");
  const incidentReport = JSON.parse(fs.readFileSync(incidentReportPath, "utf8"));
  const inventory = inventoryEntry(
    incidentFixture.recoveryIncidentRoot,
    "incidents/recoverable-roundtrip.json"
  );
  Object.assign(incidentReport.incidents[0], {
    size_bytes: inventory.size_bytes,
    sha256: inventory.sha256
  });
  writeJson(incidentReportPath, incidentReport);
  assert.throws(
    () =>
      writePublicReviewDossier({
        repoRoot: incidentFixture.root,
        validationReceiptPath: incidentFixture.validationReceiptPath,
        provenanceLedgerPath: incidentFixture.provenanceLedgerPath,
        issueKitDir: incidentFixture.issueKitDir,
        recoveryIncidentRoot: incidentFixture.recoveryIncidentRoot,
        outputDir: incidentFixture.outputDir
      }),
    /incident content does not match summary inventory/
  );
});

test("review dossier rejects unexpected imported manifest and incident fields", () => {
  for (const target of [
    "issue",
    "witness",
    "recovery",
    "incident",
    "issue_nested",
    "witness_nested",
    "incident_nested",
    "issue_wrong_type",
    "witness_wrong_type",
    "incident_wrong_type"
  ]) {
    const fixture = createDossierFixtureRoot();
    const paths = {
      issue: path.join(fixture.issueKitDir, "issue-reproduction-kit.json"),
      witness: path.join(fixture.releaseWitnessDir, "release-witness.json"),
      recovery: path.join(fixture.recoveryIncidentRoot, "report.json"),
      incident: path.join(
        fixture.recoveryIncidentRoot,
        "incidents",
        "recoverable-roundtrip.json"
      )
    };
    const baseTarget = target.startsWith("issue")
      ? "issue"
      : target.startsWith("witness")
        ? "witness"
        : target.startsWith("incident")
          ? "incident"
          : "recovery";
    const payload = JSON.parse(fs.readFileSync(paths[baseTarget], "utf8"));
    if (target === "issue_nested") {
      payload.support_bundle = { customerEmail: "alice@example.com" };
    } else if (target === "witness_nested") {
      payload.local_evidence[0].internalNotes = "customer escalation";
    } else if (target === "incident_nested") {
      payload.steps[0].artifact = { customerEmail: "alice@example.com" };
    } else if (target === "issue_wrong_type") {
      payload.requested_repo_evidence_categories = [{ message: "Private customer Alice" }];
    } else if (target === "witness_wrong_type") {
      payload.release_tag = { message: "Private customer Alice" };
    } else if (target === "incident_wrong_type") {
      payload.steps[0].artifact = {
        workspace_relative_path: "artifacts/recovery-drill/public.json",
        size_bytes: "x",
        sha256: { message: "Private customer Alice" }
      };
    } else {
      payload.customerEmail = "alice@example.com";
    }
    writeJson(paths[baseTarget], payload);
    if (baseTarget === "incident") {
      const reportPath = paths.recovery;
      const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
      const updated = inventoryEntry(
        fixture.recoveryIncidentRoot,
        "incidents/recoverable-roundtrip.json"
      );
      report.incidents[0].size_bytes = updated.size_bytes;
      report.incidents[0].sha256 = updated.sha256;
      writeJson(reportPath, report);
    }
    assert.throws(
      () =>
        writePublicReviewDossier({
          repoRoot: fixture.root,
          validationReceiptPath: fixture.validationReceiptPath,
          provenanceLedgerPath: fixture.provenanceLedgerPath,
          issueKitDir: fixture.issueKitDir,
          releaseWitnessDir: fixture.releaseWitnessDir,
          recoveryIncidentRoot: fixture.recoveryIncidentRoot,
          outputDir: fixture.outputDir
        }),
      /unexpected keys: (?:customerEmail|internalNotes)|array of strings|status and release_tag|artifact proof is invalid/
    );
  }
});

test("review dossier preserves canonical witness and recovery evidence", () => {
  const fixture = createDossierFixtureRoot();
  const witnessPath = path.join(fixture.releaseWitnessDir, "release-witness.json");
  const witness = JSON.parse(fs.readFileSync(witnessPath, "utf8"));
  witness.workflow_context = { workflow_run_id: "fixture-run", workflow_sha: "a1".repeat(20) };
  witness.local_publish_inventory = { derivation: "local", file_count: 0, files: [] };
  witness.publish_manifest_delta = {
    derivation: "local",
    release_index_vs_staged_manifests: { status: "ok" },
    publish_directory_vs_manifest_inventory: { status: "ok" }
  };
  witness.updater_provenance = { derivation: "local", status: "ok" };
  witness.boundary_regression = {
    derivation: "local",
    status: "ok",
    checked_files: [],
    checks: []
  };
  witness.optional_github_release_state = { status: "not_provided", provided: false };
  writeJson(witnessPath, witness);
  const incidentPath = path.join(
    fixture.recoveryIncidentRoot,
    "incidents",
    "recoverable-roundtrip.json"
  );
  const incident = JSON.parse(fs.readFileSync(incidentPath, "utf8"));
  incident.source_report_path = "artifacts/recovery-drill/report.json";
  incident.scenario_root = "artifacts/recovery-drill/recoverable-roundtrip";
  incident.details = ["fixture mode"];
  incident.steps[0].details = ["public fixture check"];
  incident.steps[0].artifact = {
    workspace_relative_path: "artifacts/recovery-drill/public.json",
    size_bytes: 2,
    sha256: "a".repeat(64)
  };
  writeJson(incidentPath, incident);
  const reportPath = path.join(fixture.recoveryIncidentRoot, "report.json");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  report.source = { recovery_drill_report_path: "artifacts/recovery-drill/report.json" };
  const updated = inventoryEntry(
    fixture.recoveryIncidentRoot,
    "incidents/recoverable-roundtrip.json"
  );
  report.incidents[0].size_bytes = updated.size_bytes;
  report.incidents[0].sha256 = updated.sha256;
  writeJson(reportPath, report);

  writePublicReviewDossier({
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    issueKitDir: fixture.issueKitDir,
    releaseWitnessDir: fixture.releaseWitnessDir,
    recoveryIncidentRoot: fixture.recoveryIncidentRoot,
    outputDir: fixture.outputDir
  });
  const copiedWitness = JSON.parse(
    fs.readFileSync(
      path.join(fixture.outputDir, "evidence", "release-witness", "release-witness.json"),
      "utf8"
    )
  );
  const copiedIncident = JSON.parse(
    fs.readFileSync(
      path.join(
        fixture.outputDir,
        "evidence",
        "recovery-incident-fixtures",
        "incidents",
        "recoverable-roundtrip.json"
      ),
      "utf8"
    )
  );
  assert.deepEqual(copiedWitness.workflow_context, witness.workflow_context);
  assert.equal(Object.hasOwn(copiedWitness, "release_scope"), false);
  assert.deepEqual(copiedWitness.publish_manifest_delta, witness.publish_manifest_delta);
  assert.deepEqual(copiedWitness.updater_provenance, witness.updater_provenance);
  assert.deepEqual(copiedWitness.boundary_regression, witness.boundary_regression);
  assert.deepEqual(copiedWitness.local_publish_inventory, witness.local_publish_inventory);
  assert.deepEqual(copiedIncident.details, incident.details);
  assert.deepEqual(copiedIncident.steps[0].artifact, incident.steps[0].artifact);
});

test("review dossier only accepts a commit SHA in the release witness workflow context", () => {
  const fixture = createDossierFixtureRoot();
  const witnessPath = path.join(fixture.releaseWitnessDir, "release-witness.json");
  const witness = JSON.parse(fs.readFileSync(witnessPath, "utf8"));
  const buildDossier = () => writePublicReviewDossier({
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    issueKitDir: fixture.issueKitDir,
    releaseWitnessDir: fixture.releaseWitnessDir,
    outputDir: fixture.outputDir
  });
  for (const workflowSha of ["f".repeat(39), "f".repeat(40) + "\n", { message: "private" }]) {
    writeJson(witnessPath, { ...witness, workflow_context: { workflow_sha: workflowSha } });
    assert.throws(buildDossier, /workflow_sha must be a 40-character/);
  }
  writeJson(witnessPath, { ...witness, updater_provenance: { workflow_sha: "f".repeat(40) } });
  assert.throws(buildDossier, /unexpected keys: workflow_sha/);
});

test("review dossier only accepts release scope as a recognized top-level witness field", () => {
  const fixture = createDossierFixtureRoot();
  const witnessPath = path.join(fixture.releaseWitnessDir, "release-witness.json");
  const witness = JSON.parse(fs.readFileSync(witnessPath, "utf8"));
  const buildDossier = () => writePublicReviewDossier({
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    issueKitDir: fixture.issueKitDir,
    releaseWitnessDir: fixture.releaseWitnessDir,
    outputDir: fixture.outputDir
  });
  for (const releaseScope of [null, "macos", "windows-linux\n", { status: "private fixture" }]) {
    writeJson(witnessPath, { ...witness, release_scope: releaseScope });
    assert.throws(buildDossier, /release_scope must be all or windows-linux/);
  }
  writeJson(witnessPath, {
    ...witness,
    release_scope: "all",
    updater_provenance: { release_scope: "windows-linux" }
  });
  assert.throws(buildDossier, /unexpected keys: release_scope/);
});

test("review dossier accepts a recovery pack built by the canonical generator", () => {
  const fixture = createDossierFixtureRoot();
  fs.rmSync(fixture.recoveryIncidentRoot, { recursive: true, force: true });
  const drillRoot = path.join(fixture.root, "artifacts", "recovery-drill");
  writeJson(path.join(drillRoot, "compatibility-matrix", "report.json"), {
    status: "pass"
  });
  const scenarios = [
    ["recoverable-roundtrip", "recoverable", "workspace_backup"],
    ["blocked-newer-bundle", "blocked", "bundle_import"],
    ["manual-checksum-mismatch", "manual_intervention_required", "integrity_audit"]
  ].map(([id, classification, stepId]) => {
    const artifactPath = `${id}/artifact.json`;
    writeJson(path.join(drillRoot, artifactPath), { status: "fixture" });
    return {
      id,
      title: `Fixture ${id}`,
      classification,
      scenario_root: id,
      details: ["public generated fixture"],
      steps: [
        {
          id: stepId,
          status: classification === "recoverable" ? "pass" : classification,
          artifact_path: artifactPath,
          details: ["public generated fixture step"]
        }
      ]
    };
  });
  writeJson(path.join(drillRoot, "report.json"), {
    version: 1,
    root: "artifacts/recovery-drill",
    compatibility_report_path: "compatibility-matrix/report.json",
    scenarios
  });
  buildRecoveryIncidentFixturePack({ repoRoot: fixture.root });
  const generatedRecoveryRoot = path.join(
    fixture.root,
    "artifacts",
    "recovery-incident-fixtures"
  );

  const result = writePublicReviewDossier({
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    issueKitDir: fixture.issueKitDir,
    recoveryIncidentRoot: generatedRecoveryRoot,
    outputDir: fixture.outputDir
  });
  assert.equal(result.status, "ok");
  const copied = JSON.parse(
    fs.readFileSync(
      path.join(
        fixture.outputDir,
        "evidence",
        "recovery-incident-fixtures",
        "incidents",
        "blocked-newer-bundle.json"
      ),
      "utf8"
    )
  );
  assert.equal(copied.steps[0].id, "bundle_import");
  assert.equal(copied.steps[0].artifact.sha256.length, 64);
});

function assertCanonicalGeneratedReleaseWitness({ releaseScope, signUpdater }) {
  const fixture = createDossierFixtureRoot();
  fs.rmSync(fixture.releaseWitnessDir, { recursive: true, force: true });
  for (const relativePath of [
    "docs/process/release.md",
    "docs/process/release-rollback-drill.md",
    "docs/process/transfer-fixtures.md"
  ]) {
    fs.mkdirSync(path.dirname(path.join(fixture.root, relativePath)), { recursive: true });
    fs.writeFileSync(path.join(fixture.root, relativePath), "# Fixture\n");
  }
  const staged = buildStagedDownloadsFixture(fixture.root, { releaseScope, signUpdater });
  const assetDirectory = path.join(fixture.root, "release-publish");
  prepareReleasePublishDirectory({
    downloadsRoot: staged.downloadsRoot,
    assetDirectory,
    releaseTag: staged.releaseTag,
    releaseScope,
    repo: "900Labs/900Project",
    signUpdater,
    notes: "Public fixture release",
    generatedAt: "2026-07-11T00:00:00.000Z"
  });
  writeReleaseEvidenceLedger({
    downloadsRoot: staged.downloadsRoot,
    assetDirectory,
    releaseTag: staged.releaseTag,
    releaseScope,
    repo: "900Labs/900Project",
    signUpdater,
    notes: "Public fixture release",
    generatedAt: "2026-07-11T00:00:00.000Z",
    workflowRunId: "fixture-run",
    workflowRunUrl: "https://github.com/900Labs/900Project/actions/runs/fixture-run",
    workflowName: "Release",
    workspaceRoot: fixture.root
  });
  const generatedWitness = writeReleaseWitnessPack({
    workspaceRoot: fixture.root,
    boundaryRepoRoot: process.cwd(),
    releaseScope,
    outputDir: fixture.releaseWitnessDir
  }).witness;

  writePublicReviewDossier({
    repoRoot: fixture.root,
    validationReceiptPath: fixture.validationReceiptPath,
    provenanceLedgerPath: fixture.provenanceLedgerPath,
    issueKitDir: fixture.issueKitDir,
    releaseWitnessDir: fixture.releaseWitnessDir,
    outputDir: fixture.outputDir
  });
  const copiedWitness = JSON.parse(
    fs.readFileSync(
      path.join(fixture.outputDir, "evidence", "release-witness", "release-witness.json"),
      "utf8"
    )
  );
  assert.equal(copiedWitness.release_scope, releaseScope);
  assert.deepEqual(copiedWitness.workflow_context, generatedWitness.workflow_context);
  assert.deepEqual(copiedWitness.publish_manifest_delta, generatedWitness.publish_manifest_delta);
  assert.deepEqual(copiedWitness.updater_provenance, generatedWitness.updater_provenance);
  assert.deepEqual(copiedWitness.boundary_regression, generatedWitness.boundary_regression);
}

test("review dossier preserves an all-platform witness built by the canonical release generator", () => {
  assertCanonicalGeneratedReleaseWitness({ releaseScope: "all", signUpdater: true });
});

test("review dossier preserves a Windows and Linux witness built by the canonical release generator", () => {
  assertCanonicalGeneratedReleaseWitness({ releaseScope: "windows-linux", signUpdater: false });
});
