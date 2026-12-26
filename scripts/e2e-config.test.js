import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { resolveConfig } from "vite";
import { parseWorkflowYaml } from "./release/workflow-yaml.js";

const playwrightConfig = fs.readFileSync("playwright.config.ts", "utf8");
const viteConfig = fs.readFileSync("vite.config.ts", "utf8");
const ciWorkflow = fs.readFileSync(".github/workflows/ci.yml", "utf8");
const smokeSpec = fs.readFileSync("tests/e2e/smoke.spec.ts", "utf8");

test("the frontend build exposes only public environment prefixes", async () => {
  const config = await resolveConfig({}, "build", "production");
  assert.deepEqual(config.envPrefix, ["VITE_", "TAURI_ENV_"]);
});

test("Playwright owns a bounded Chromium web server lifecycle", () => {
  assert.match(playwrightConfig, /command: "pnpm dev"/);
  assert.match(playwrightConfig, /url: "http:\/\/127\.0\.0\.1:1420"/);
  assert.match(playwrightConfig, /reuseExistingServer: !process\.env\.CI/);
  assert.match(playwrightConfig, /name: "chromium"/);
  assert.match(playwrightConfig, /trace: "retain-on-failure"/);
});

test("dev server stays reachable on IPv4 loopback for the browser shell", () => {
  assert.match(viteConfig, /host: true/);
  assert.match(viteConfig, /port: 1420/);
  assert.match(viteConfig, /strictPort: true/);
});

test("CI installs Chromium and retains failure evidence", () => {
  assert.match(ciWorkflow, /browser-e2e:/);
  assert.match(ciWorkflow, /playwright install --with-deps chromium/);
  assert.match(ciWorkflow, /pnpm run test:e2e/);
  assert.match(ciWorkflow, /if: failure\(\)/);
  assert.match(ciWorkflow, /playwright-report\//);
  assert.match(ciWorkflow, /test-results\//);
});

test("browser smoke explicitly proves native IPC is absent", () => {
  assert.match(smokeSpec, /limited browser shell without native IPC/);
  assert.match(smokeSpec, /"__TAURI_INTERNALS__" in window/);
  assert.match(smokeSpec, /toBe\(false\)/);
});

test("CI runs desktop localization and inspects native reports on both supported systems", () => {
  const { jobs, permissions } = parseWorkflowYaml(ciWorkflow);
  const job = jobs.localization;
  assert.equal(permissions.contents, "read");
  assert.equal(job["runs-on"], "${{ matrix.os }}");
  assert.deepEqual(job.strategy.matrix.os.map((os) => os.split("-")[0]).sort(), ["ubuntu", "windows"]);
  assert.equal(job.strategy["fail-fast"], false);
  assert.ok(!job["continue-on-error"]);
  const fixture = job.steps.find((step) => step.env?.PROJECT_REPORT_TEST_OUTPUT);
  assert.match(fixture.run, /cargo test .*report_locale_tests/);
  for (const platform of ["Windows", "Linux"]) {
    const steps = job.steps.filter((step) => step.if?.includes(`runner.os == '${platform}'`));
    assert.ok(steps.some((step) => step.run.includes("locale-desktop.mjs")));
    assert.ok(steps.some((step) => step.run.includes("verify_localized_pdfs.py")));
  }
  for (const step of job.steps) {
    assert.ok(!step["continue-on-error"]);
    assert.doesNotMatch(step.uses ?? "", /upload-artifact/);
  }
});
