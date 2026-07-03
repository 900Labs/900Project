import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildFixtureProvenanceLedger,
  FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION,
  loadFixtureProvenanceInputs,
  runFixtureProvenanceLedgerCommand,
  verifyFixtureProvenanceContract
} from "./fixture-provenance-ledger.js";

test("fixture provenance contract passes on the current repo", () => {
  const inputs = loadFixtureProvenanceInputs({ repoRoot: process.cwd() });
  const contract = verifyFixtureProvenanceContract(inputs);

  assert.equal(contract.packageScript.name, "maintainer:provenance:ledger");
  assert.equal(
    contract.packageScript.command,
    "node scripts/maintainers/fixture-provenance-ledger.js"
  );
  assert.ok(
    contract.requiredPaths.includes("docs/process/fixture-provenance-ledger.md")
  );
  assert.ok(contract.requiredPaths.includes("scripts/fixture-provenance-families.js"));
});

test("fixture provenance CLI prints a machine-readable report and writes the output file", () => {
  const outputRoot = fs.mkdtempSync(
    path.join(os.tmpdir(), "900project-fixture-provenance-")
  );
  const outputPath = path.join(outputRoot, "report.json");

  const result = runFixtureProvenanceLedgerCommand({
    repoRoot: process.cwd(),
    argv: ["--output-path", outputPath]
  });

  assert.equal(result.status, "ok");
  assert.equal(result.outputPath, outputPath);
  assert.ok(fs.existsSync(outputPath));
  assert.equal(result.ledger.format_version, FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION);
  assert.equal(result.ledger.ledger_type, "fixture-provenance-ledger");
  assert.ok(Array.isArray(result.ledger.families));
  assert.ok(result.ledger.families.some((family) => family.id === "transfer-fixtures"));
  assert.ok(result.ledger.families.some((family) => family.id === "validation-receipts"));
  assert.ok(
    result.ledger.families.every((family) => Array.isArray(family.artifacts))
  );
});

test("fixture provenance command can list maintained families", () => {
  const result = runFixtureProvenanceLedgerCommand({
    repoRoot: process.cwd(),
    argv: ["--list-families"]
  });

  assert.equal(result.status, "ok");
  assert.ok(Array.isArray(result.families));
  assert.ok(result.families.some((family) => family.id === "performance-gates"));
  assert.ok(result.families.some((family) => family.id === "release-witness-pack"));
});

test("verifyFixtureProvenanceContract fails when the package script drifts", () => {
  const inputs = loadFixtureProvenanceInputs({ repoRoot: process.cwd() });
  inputs.packageManifest.scripts["maintainer:provenance:ledger"] =
    "node scripts/maintainers/fixture-provenance-missing.js";

  assert.throws(
    () => verifyFixtureProvenanceContract(inputs),
    /maintainer:provenance:ledger/
  );
});

test("buildFixtureProvenanceLedger reports artifact metadata on the current repo", () => {
  const ledger = buildFixtureProvenanceLedger({
    repoRoot: process.cwd(),
    generatedAt: "2026-07-03T00:00:00.000Z"
  });
  const validationFamily = ledger.families.find(
    (family) => family.id === "validation-receipts"
  );

  assert.ok(validationFamily);
  assert.equal(validationFamily.provenance_classification, "derived-local");
  assert.ok(
    validationFamily.artifacts.every(
      (artifact) => typeof artifact.workspace_relative_path === "string"
    )
  );
});
