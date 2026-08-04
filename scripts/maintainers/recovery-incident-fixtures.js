#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { readOption } from "../release/cli-options.js";
import {
  assertNoSymlinkComponents,
  assertSafeInputPath,
  buildAtomicPublicSafeArtifact,
  canonicalizePotentialPath,
  pathIsWithinRoot,
  readSafeJson,
  sha256File
} from "../public-safe-artifacts.js";

export const RECOVERY_INCIDENT_FIXTURE_PACK_FORMAT_VERSION = 1;
export const DEFAULT_RECOVERY_DRILL_ROOT = "artifacts/recovery-drill";
export const DEFAULT_RECOVERY_INCIDENT_FIXTURE_OUTPUT_ROOT =
  "artifacts/recovery-incident-fixtures";
export const RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME = "report.json";
export const RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY = "incidents";

const REQUIRED_CLASSIFICATIONS = Object.freeze([
  "recoverable",
  "blocked",
  "manual_intervention_required"
]);
const MISSING_AFTER_STEP_IDS = new Set(["prune_orphan_attachment_blobs"]);
const POSIX_ABSOLUTE_PATH_PATTERN = /(^|[\s([{"'])\/[^\s)>"']+/;
const WINDOWS_DRIVE_ABSOLUTE_PATH_PATTERN = /(^|[\s([{"'])[A-Za-z]:[\\/][^\s)>"']+/;
const WINDOWS_UNC_ABSOLUTE_PATH_PATTERN =
  /(^|[\s([{"'])\\\\[^\\/\s)>"']+[\\/][^\s)>"']+/;
const WINDOWS_ROOTED_ABSOLUTE_PATH_PATTERN =
  /(^|[\s([{"'])\\[^\\/\s)>"']+(?:[\\/][^\s)>"']+)+/;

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

function resolveRepoPath(repoRoot, targetPath) {
  ensure(typeof targetPath === "string" && targetPath.trim().length > 0, "Path is required");

  const resolved = path.isAbsolute(targetPath)
    ? path.resolve(targetPath)
    : path.resolve(repoRoot, targetPath);
  const relative = path.relative(repoRoot, resolved);

  ensure(
    relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative),
    `Path must stay inside the repository: ${targetPath}`
  );

  return resolved;
}

function relativeFromRepo(repoRoot, absolutePath) {
  return toPortablePath(path.relative(repoRoot, absolutePath));
}

function resolveDrillArtifactPath(drillRoot, relativeArtifactPath, label) {
  ensure(
    typeof relativeArtifactPath === "string" &&
      relativeArtifactPath.length > 0 &&
      !path.isAbsolute(relativeArtifactPath),
    `${label} must be a non-empty relative path`
  );

  const resolved = path.resolve(drillRoot, relativeArtifactPath);
  const relative = path.relative(drillRoot, resolved);
  ensure(
    relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative),
    `${label} must stay inside the recovery drill root: ${relativeArtifactPath}`
  );
  assertNoSymlinkComponents(resolved, { allowMissing: true });
  ensure(
    pathIsWithinRoot(fs.realpathSync(drillRoot), canonicalizePotentialPath(resolved)),
    `${label} must stay canonically inside the recovery drill root: ${relativeArtifactPath}`
  );

  return resolved;
}

function readJson(filePath) {
  return readSafeJson(filePath);
}

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function containsAbsolutePathFragment(value) {
  return (
    POSIX_ABSOLUTE_PATH_PATTERN.test(value) ||
    WINDOWS_DRIVE_ABSOLUTE_PATH_PATTERN.test(value) ||
    WINDOWS_UNC_ABSOLUTE_PATH_PATTERN.test(value) ||
    WINDOWS_ROOTED_ABSOLUTE_PATH_PATTERN.test(value)
  );
}

function sanitizeStringList(values, label, disallowedFragments) {
  ensure(Array.isArray(values), `${label} must be an array`);

  return values.map((value, index) => {
    ensure(typeof value === "string", `${label}[${index}] must be a string`);
    ensure(
      !containsAbsolutePathFragment(value),
      `${label}[${index}] must not contain absolute filesystem paths`
    );
    for (const fragment of disallowedFragments) {
      ensure(
        fragment.length === 0 || !value.includes(fragment),
        `${label}[${index}] must not contain absolute filesystem paths`
      );
    }
    return value;
  });
}

function artifactProvenance(repoRoot, drillRoot, relativeArtifactPath, label, options = {}) {
  const absolutePath = resolveDrillArtifactPath(drillRoot, relativeArtifactPath, label);
  const workspaceRelativePath = relativeFromRepo(repoRoot, absolutePath);

  if (!fs.existsSync(absolutePath)) {
    ensure(
      options.allowMissingAfterStep === true,
      `${label} is missing: ${relativeArtifactPath}`
    );
    return {
      workspace_relative_path: workspaceRelativePath,
      missing_after_step: true,
      missing_reason: "artifact_removed_by_repair"
    };
  }

  const canonicalPath = assertSafeInputPath(absolutePath, { kind: "file" });
  ensure(
    pathIsWithinRoot(fs.realpathSync(drillRoot), canonicalPath),
    `${label} must stay canonically inside the recovery drill root`
  );
  const stats = fs.lstatSync(canonicalPath);
  ensure(stats.isFile(), `${label} must point to a file: ${relativeArtifactPath}`);

  return {
    workspace_relative_path: workspaceRelativePath,
    size_bytes: stats.size,
    sha256: sha256File(canonicalPath)
  };
}

function rootsOverlap(leftPath, rightPath) {
  const leftToRight = path.relative(leftPath, rightPath);
  if (
    leftToRight === "" ||
    (leftToRight !== ".." &&
      !leftToRight.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(leftToRight))
  ) {
    return true;
  }

  const rightToLeft = path.relative(rightPath, leftPath);
  return (
    rightToLeft === "" ||
    (rightToLeft !== ".." &&
      !rightToLeft.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(rightToLeft))
  );
}

function validateReport({
  repoRoot,
  drillRoot,
  reportPath,
  report
}) {
  ensure(isRecord(report), "Recovery drill report must be a JSON object");
  ensure(
    Array.isArray(report.scenarios) && report.scenarios.length > 0,
    "Recovery drill report must include at least one scenario"
  );
  ensure(
    typeof report.compatibility_report_path === "string" &&
      report.compatibility_report_path.length > 0,
    "Recovery drill report is missing compatibility_report_path"
  );

  if (typeof report.root === "string" && report.root.length > 0) {
    const reportRoot = resolveRepoPath(repoRoot, report.root);
    ensure(
      path.resolve(reportRoot) === path.resolve(drillRoot),
      `Recovery drill report root does not match the selected drill root: ${report.root}`
    );
  }

  const compatibilityReport = artifactProvenance(
    repoRoot,
    drillRoot,
    report.compatibility_report_path,
    "Recovery drill compatibility report"
  );

  const disallowedFragments = [repoRoot, drillRoot, reportPath];
  const reportScenarios = [...report.scenarios].sort((left, right) =>
    left.id.localeCompare(right.id)
  );
  const scenarioIds = new Set();
  const classificationMap = new Map(
    REQUIRED_CLASSIFICATIONS.map((classification) => [classification, []])
  );

  const incidents = reportScenarios.map((scenario, index) => {
    ensure(isRecord(scenario), `Scenario at index ${index} must be a JSON object`);
    ensure(
      typeof scenario.id === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(scenario.id),
      "Scenario id must be a strict lowercase slug"
    );
    ensure(!scenarioIds.has(scenario.id), `Scenario id must be unique: ${scenario.id}`);
    scenarioIds.add(scenario.id);
    ensure(
      typeof scenario.title === "string" && scenario.title.length > 0,
      `Scenario ${scenario.id} title is required`
    );
    ensure(
      REQUIRED_CLASSIFICATIONS.includes(scenario.classification),
      `Scenario ${scenario.id} has unsupported classification: ${scenario.classification}`
    );
    ensure(
      typeof scenario.scenario_root === "string" && scenario.scenario_root.length > 0,
      `Scenario ${scenario.id} is missing scenario_root`
    );

    const scenarioRootPath = resolveDrillArtifactPath(
      drillRoot,
      scenario.scenario_root,
      `Scenario ${scenario.id} root`
    );
    const canonicalScenarioRoot = assertSafeInputPath(scenarioRootPath, { kind: "directory" });
    ensure(
      pathIsWithinRoot(fs.realpathSync(drillRoot), canonicalScenarioRoot),
      `Scenario ${scenario.id} root must stay canonically inside the recovery drill root`
    );
    ensure(
      fs.existsSync(canonicalScenarioRoot) && fs.lstatSync(canonicalScenarioRoot).isDirectory(),
      `Scenario ${scenario.id} root directory is missing: ${scenario.scenario_root}`
    );
    const details = sanitizeStringList(
      scenario.details ?? [],
      `Scenario ${scenario.id} details`,
      disallowedFragments
    );
    ensure(Array.isArray(scenario.steps), `Scenario ${scenario.id} steps must be an array`);
    ensure(scenario.steps.length > 0, `Scenario ${scenario.id} must include at least one step`);

    const steps = scenario.steps.map((step, stepIndex) => {
      ensure(
        isRecord(step),
        `Scenario ${scenario.id} step at index ${stepIndex} must be a JSON object`
      );
      ensure(
        typeof step.id === "string" && step.id.length > 0,
        `Scenario ${scenario.id} step id is required`
      );
      ensure(
        typeof step.status === "string" && step.status.length > 0,
        `Scenario ${scenario.id} step ${step.id} status is required`
      );

      const stepDetails = sanitizeStringList(
        step.details ?? [],
        `Scenario ${scenario.id} step ${step.id} details`,
        disallowedFragments
      );
      let provenance = null;

      if (step.artifact_path != null) {
        ensure(
          typeof step.artifact_path === "string" && step.artifact_path.length > 0,
          `Scenario ${scenario.id} step ${step.id} artifact_path must be a string when present`
        );
        provenance = artifactProvenance(
          repoRoot,
          drillRoot,
          step.artifact_path,
          `Scenario ${scenario.id} step ${step.id} artifact`,
          {
            allowMissingAfterStep:
              step.status === "pass" && MISSING_AFTER_STEP_IDS.has(step.id)
          }
        );
      }

      return {
        id: step.id,
        status: step.status,
        details: stepDetails,
        artifact: provenance
      };
    });

    const incident = {
      format_version: RECOVERY_INCIDENT_FIXTURE_PACK_FORMAT_VERSION,
      scenario_id: scenario.id,
      title: scenario.title,
      classification: scenario.classification,
      source_report_path: relativeFromRepo(repoRoot, reportPath),
      scenario_root: relativeFromRepo(repoRoot, scenarioRootPath),
      details,
      steps
    };

    classificationMap.get(scenario.classification).push({
      scenario_id: scenario.id,
      incident_relative_path: toPortablePath(
        path.join(RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY, `${scenario.id}.json`)
      )
    });

    return incident;
  });

  for (const classification of REQUIRED_CLASSIFICATIONS) {
    ensure(
      classificationMap.get(classification).length > 0,
      `Recovery drill report must include at least one ${classification} scenario`
    );
  }

  return {
    compatibilityReport,
    incidents,
    classifications: REQUIRED_CLASSIFICATIONS.map((classification) => ({
      classification,
      incident_count: classificationMap.get(classification).length,
      incidents: classificationMap.get(classification)
    }))
  };
}

export function buildRecoveryIncidentFixturePack({
  repoRoot,
  recoveryDrillRoot = DEFAULT_RECOVERY_DRILL_ROOT,
  reportPath = null,
  outputRoot = DEFAULT_RECOVERY_INCIDENT_FIXTURE_OUTPUT_ROOT
}) {
  ensure(typeof repoRoot === "string" && repoRoot.length > 0, "repoRoot is required");

  const drillRootPath = resolveRepoPath(repoRoot, recoveryDrillRoot);
  assertSafeInputPath(drillRootPath, { kind: "directory" });
  ensure(
    fs.existsSync(drillRootPath) && fs.statSync(drillRootPath).isDirectory(),
    `Recovery drill root is missing: ${recoveryDrillRoot}`
  );

  const recoveryReportPath = reportPath
    ? resolveRepoPath(repoRoot, reportPath)
    : path.join(drillRootPath, "report.json");
  assertSafeInputPath(recoveryReportPath, { kind: "file" });
  ensure(
    fs.existsSync(recoveryReportPath) && fs.statSync(recoveryReportPath).isFile(),
    `Recovery drill report is missing: ${relativeFromRepo(repoRoot, recoveryReportPath)}`
  );

  const outputRootPath = resolveRepoPath(repoRoot, outputRoot);
  assertNoSymlinkComponents(outputRootPath, { allowMissing: true });
  ensure(
    !rootsOverlap(path.resolve(outputRootPath), path.resolve(drillRootPath)),
    "Recovery incident fixture output root must not overlap the recovery drill root"
  );

  const report = readJson(recoveryReportPath);
  const validated = validateReport({
    repoRoot,
    drillRoot: drillRootPath,
    reportPath: recoveryReportPath,
    report
  });

  const reportRelativePath = relativeFromRepo(repoRoot, recoveryReportPath);
  const atomic = buildAtomicPublicSafeArtifact({
    outputPath: outputRootPath,
    inputPaths: [drillRootPath, recoveryReportPath],
    build(temporaryOutputRoot) {
      const incidentInventory = [];
      for (const incident of validated.incidents) {
        const relativePath = path.join(
          RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY,
          `${incident.scenario_id}.json`
        );
        const incidentPath = path.join(temporaryOutputRoot, relativePath);
        writeJson(incidentPath, incident);
        incidentInventory.push({
          scenario_id: incident.scenario_id,
          classification: incident.classification,
          title: incident.title,
          incident_relative_path: toPortablePath(relativePath),
          size_bytes: fs.lstatSync(incidentPath).size,
          sha256: sha256File(incidentPath)
        });
      }

      const summary = {
        format_version: RECOVERY_INCIDENT_FIXTURE_PACK_FORMAT_VERSION,
        source: {
          recovery_drill_root: relativeFromRepo(repoRoot, drillRootPath),
          recovery_drill_report_path: reportRelativePath,
          recovery_drill_report_sha256: sha256File(recoveryReportPath),
          compatibility_report: validated.compatibilityReport
        },
        classifications: validated.classifications,
        incident_count: validated.incidents.length,
        incidents: incidentInventory
      };
      writeJson(
        path.join(temporaryOutputRoot, RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME),
        summary
      );
      return summary;
    }
  });
  const summary = atomic.result;

  return {
    status: "ok",
    output_root: relativeFromRepo(repoRoot, atomic.outputPath),
    summary_relative_path: toPortablePath(RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME),
    incident_count: summary.incident_count,
    classifications: summary.classifications
  };
}

export function runRecoveryIncidentFixturePackCommand({
  repoRoot = process.cwd(),
  argv = process.argv
} = {}) {
  const recoveryDrillRoot = readOption("root", DEFAULT_RECOVERY_DRILL_ROOT, argv);
  const reportPath = readOption("report-path", "", argv) || null;
  const outputRoot = readOption(
    "output-root",
    DEFAULT_RECOVERY_INCIDENT_FIXTURE_OUTPUT_ROOT,
    argv
  );

  return buildRecoveryIncidentFixturePack({
    repoRoot,
    recoveryDrillRoot,
    reportPath,
    outputRoot
  });
}

const entryScriptPath = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : null;

if (entryScriptPath === import.meta.url) {
  try {
    const result = runRecoveryIncidentFixturePackCommand();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}
