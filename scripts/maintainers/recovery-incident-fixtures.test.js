import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildRecoveryIncidentFixturePack,
  RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME
} from "./recovery-incident-fixtures.js";

const RECOVERY_INCIDENT_FIXTURE_SCRIPT_PATH = fileURLToPath(
  new URL("./recovery-incident-fixtures.js", import.meta.url)
);

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function writeText(filePath, text) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text);
}

function sha256Text(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function createRecoveryDrillFixtureRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "recovery-incident-fixtures-"));
  const drillRoot = path.join(root, "artifacts", "recovery-drill");

  writeJson(path.join(drillRoot, "compatibility-matrix", "report.json"), {
    status: "pass",
    supported_versions: [1, 2, 3]
  });

  const scenarioDefinitions = [
    {
      id: "blocked-newer-bundle",
      title: "Blocked import for unsupported newer bundle schema",
      classification: "blocked",
      details: [
        "import blocked before trusted recovery",
        "target_counts=projects:0 tasks:0"
      ],
      steps: [
        {
          id: "bundle_import",
          status: "blocked",
          artifactPath: "blocked-newer-bundle/future-bundle.900proj",
          artifactText: "future bundle bytes\n",
          details: ["bundle schema newer than this app supports"]
        }
      ]
    },
    {
      id: "manual-checksum-mismatch",
      title: "Manual intervention for checksum-mismatched live attachment blob",
      classification: "manual_intervention_required",
      details: [
        "integrity audit found report-only corruption after deliberate damage",
        "blocking_finding_count=1"
      ],
      steps: [
        {
          id: "integrity_audit",
          status: "manual_intervention_required",
          artifactPath: "manual-checksum-mismatch/integrity.manual.json",
          artifactJson: {
            healthy: false,
            findings: [{ code: "attachment_blob_checksum_mismatch" }]
          },
          details: ["attachment_blob_checksum_mismatch is blocking and report-only"]
        }
      ]
    },
    {
      id: "recoverable-roundtrip",
      title: "Recoverable roundtrip through backup and bundle import",
      classification: "recoverable",
      details: [
        "source_counts=projects:1 tasks:1",
        "bundle_bytes_written=512"
      ],
      steps: [
        {
          id: "workspace_backup",
          status: "pass",
          artifactPath: "recoverable-roundtrip/backup.workspace.sqlite",
          artifactText: "sqlite backup bytes\n",
          details: ["backup reopened successfully"]
        },
        {
          id: "target_integrity_audit",
          status: "pass",
          artifactPath: "recoverable-roundtrip/target.integrity.json",
          artifactJson: { healthy: true },
          details: ["target integrity report is healthy"]
        }
      ]
    },
    {
      id: "repairable-orphan-blob",
      title: "Repairable orphan blob through the explicit prune boundary",
      classification: "recoverable",
      details: [
        "repair action stayed inside prune_orphan_attachment_blobs",
        "repaired_count=1"
      ],
      steps: [
        {
          id: "prune_orphan_attachment_blobs",
          status: "pass",
          artifactPath:
            "repairable-orphan-blob/repairable.workspace.sqlite.attachments/blobs/ab/abababababababababababababababababababababababababababababababab",
          details: ["repaired_count=1"]
        }
      ]
    }
  ];

  for (const scenario of scenarioDefinitions) {
    writeText(path.join(drillRoot, scenario.id, ".keep"), "");
    for (const step of scenario.steps) {
      if (step.artifactText) {
        writeText(path.join(drillRoot, step.artifactPath), step.artifactText);
      } else if (step.artifactJson) {
        writeJson(path.join(drillRoot, step.artifactPath), step.artifactJson);
      }
    }
  }

  const report = {
    version: 1,
    root: "artifacts/recovery-drill",
    compatibility_report_path: "compatibility-matrix/report.json",
    scenarios: scenarioDefinitions.map((scenario) => ({
      id: scenario.id,
      title: scenario.title,
      classification: scenario.classification,
      scenario_root: scenario.id,
      details: scenario.details,
      steps: scenario.steps.map((step) => ({
        id: step.id,
        status: step.status,
        artifact_path: step.artifactPath,
        details: step.details
      }))
    }))
  };

  writeJson(path.join(drillRoot, "report.json"), report);

  return {
    root,
    drillRoot,
    outputRoot: path.join(root, "artifacts", "recovery-incident-fixtures")
  };
}

test("buildRecoveryIncidentFixturePack writes deterministic public-safe incident metadata", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  const result = buildRecoveryIncidentFixturePack({
    repoRoot: fixture.root
  });

  assert.equal(result.status, "ok");
  assert.equal(result.output_root, "artifacts/recovery-incident-fixtures");
  assert.equal(result.incident_count, 4);

  const summaryPath = path.join(
    fixture.outputRoot,
    RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME
  );
  const summaryText = fs.readFileSync(summaryPath, "utf8");
  const summary = JSON.parse(summaryText);

  assert.equal(summary.format_version, 1);
  assert.equal(summary.source.recovery_drill_root, "artifacts/recovery-drill");
  assert.equal(
    summary.source.recovery_drill_report_path,
    "artifacts/recovery-drill/report.json"
  );
  assert.equal(
    summary.source.recovery_drill_report_sha256,
    sha256Text(fs.readFileSync(path.join(fixture.drillRoot, "report.json"), "utf8"))
  );
  assert.deepEqual(
    summary.classifications.map((entry) => [entry.classification, entry.incident_count]),
    [
      ["recoverable", 2],
      ["blocked", 1],
      ["manual_intervention_required", 1]
    ]
  );
  assert.deepEqual(
    summary.incidents.map((incident) => incident.scenario_id),
    [
      "blocked-newer-bundle",
      "manual-checksum-mismatch",
      "recoverable-roundtrip",
      "repairable-orphan-blob"
    ]
  );
  assert.ok(!summaryText.includes(fixture.root));

  const incident = JSON.parse(
    fs.readFileSync(
      path.join(fixture.outputRoot, "incidents", "manual-checksum-mismatch.json"),
      "utf8"
    )
  );
  assert.equal(incident.classification, "manual_intervention_required");
  assert.equal(incident.scenario_root, "artifacts/recovery-drill/manual-checksum-mismatch");
  assert.equal(incident.steps[0].artifact.workspace_relative_path, "artifacts/recovery-drill/manual-checksum-mismatch/integrity.manual.json");
  assert.ok(!JSON.stringify(incident).includes(fixture.root));

  const repairIncident = JSON.parse(
    fs.readFileSync(
      path.join(fixture.outputRoot, "incidents", "repairable-orphan-blob.json"),
      "utf8"
    )
  );
  assert.equal(
    repairIncident.steps[0].artifact.workspace_relative_path,
    "artifacts/recovery-drill/repairable-orphan-blob/repairable.workspace.sqlite.attachments/blobs/ab/abababababababababababababababababababababababababababababababab"
  );
  assert.equal(repairIncident.steps[0].artifact.missing_after_step, true);
  assert.equal(
    repairIncident.steps[0].artifact.missing_reason,
    "artifact_removed_by_repair"
  );
  assert.equal("size_bytes" in repairIncident.steps[0].artifact, false);
});

test("recovery incident fixture CLI prints a machine-readable summary", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  const output = execFileSync(
    process.execPath,
    [
      RECOVERY_INCIDENT_FIXTURE_SCRIPT_PATH,
      "--root",
      "artifacts/recovery-drill",
      "--output-root",
      "artifacts/recovery-fixture-pack"
    ],
    {
      cwd: fixture.root,
      encoding: "utf8"
    }
  );

  const parsed = JSON.parse(output);
  assert.equal(parsed.status, "ok");
  assert.equal(parsed.output_root, "artifacts/recovery-fixture-pack");
  assert.equal(parsed.summary_relative_path, "report.json");
});

test("buildRecoveryIncidentFixturePack fails when a required scenario artifact is missing", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  fs.rmSync(
    path.join(fixture.drillRoot, "manual-checksum-mismatch", "integrity.manual.json")
  );

  assert.throws(
    () =>
      buildRecoveryIncidentFixturePack({
        repoRoot: fixture.root
      }),
    /manual-checksum-mismatch step integrity_audit artifact is missing/
  );
});

test("buildRecoveryIncidentFixturePack rejects overlapping output roots without deleting the drill", () => {
  const fixture = createRecoveryDrillFixtureRepo();

  assert.throws(
    () =>
      buildRecoveryIncidentFixturePack({
        repoRoot: fixture.root,
        outputRoot: "artifacts"
      }),
    /must not overlap the recovery drill root/
  );

  assert.equal(fs.existsSync(path.join(fixture.drillRoot, "report.json")), true);
});

test("buildRecoveryIncidentFixturePack rejects generic absolute path leaks in detail strings", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  const reportPath = path.join(fixture.drillRoot, "report.json");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  report.scenarios[0].details.push("manual note: /tmp/leak-path");
  writeJson(reportPath, report);

  assert.throws(
    () =>
      buildRecoveryIncidentFixturePack({
        repoRoot: fixture.root
      }),
    /must not contain absolute filesystem paths/
  );
});

test("buildRecoveryIncidentFixturePack rejects Windows UNC absolute path leaks in detail strings", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  const reportPath = path.join(fixture.drillRoot, "report.json");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  report.scenarios[0].details.push(String.raw`manual note: \\server\share\secret.txt`);
  writeJson(reportPath, report);

  assert.throws(
    () =>
      buildRecoveryIncidentFixturePack({
        repoRoot: fixture.root
      }),
    /must not contain absolute filesystem paths/
  );
});

test("buildRecoveryIncidentFixturePack rejects rooted Windows absolute path leaks in detail strings", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  const reportPath = path.join(fixture.drillRoot, "report.json");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  report.scenarios[0].details.push(String.raw`manual note: \Users\sam\secret.txt`);
  writeJson(reportPath, report);

  assert.throws(
    () =>
      buildRecoveryIncidentFixturePack({
        repoRoot: fixture.root
      }),
    /must not contain absolute filesystem paths/
  );
});

test("buildRecoveryIncidentFixturePack fails when the drill report misses a required classification", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  const reportPath = path.join(fixture.drillRoot, "report.json");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  report.scenarios = report.scenarios.filter(
    (scenario) => scenario.classification !== "manual_intervention_required"
  );
  writeJson(reportPath, report);

  assert.throws(
    () =>
      buildRecoveryIncidentFixturePack({
        repoRoot: fixture.root
      }),
    /must include at least one manual_intervention_required scenario/
  );
});

test("recovery fixture pack rejects traversal scenario ids and preserves prior output", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  buildRecoveryIncidentFixturePack({ repoRoot: fixture.root });
  const priorSummaryPath = path.join(fixture.outputRoot, "report.json");
  const priorSummary = fs.readFileSync(priorSummaryPath, "utf8");
  const reportPath = path.join(fixture.drillRoot, "report.json");
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  report.scenarios[0].id = "../../outside";
  writeJson(reportPath, report);
  assert.throws(
    () => buildRecoveryIncidentFixturePack({ repoRoot: fixture.root }),
    /strict lowercase slug/
  );
  assert.equal(fs.readFileSync(priorSummaryPath, "utf8"), priorSummary);
  assert.equal(fs.existsSync(path.join(fixture.root, "outside.json")), false);
});

test("recovery fixture pack rejects symlinked drill artifacts without touching the target", () => {
  const fixture = createRecoveryDrillFixtureRepo();
  const report = JSON.parse(
    fs.readFileSync(path.join(fixture.drillRoot, "report.json"), "utf8")
  );
  const artifactRelativePath = report.scenarios[0].steps[0].artifact_path;
  const artifactPath = path.join(fixture.drillRoot, artifactRelativePath);
  const outsideSentinel = path.join(fixture.root, "outside-sentinel.bin");
  fs.writeFileSync(outsideSentinel, "unchanged\n");
  fs.rmSync(artifactPath);
  fs.symlinkSync(outsideSentinel, artifactPath);
  assert.throws(
    () => buildRecoveryIncidentFixturePack({ repoRoot: fixture.root }),
    /symlink/
  );
  assert.equal(fs.readFileSync(outsideSentinel, "utf8"), "unchanged\n");
  assert.equal(fs.existsSync(fixture.outputRoot), false);
});
