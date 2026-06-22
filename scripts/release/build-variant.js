#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

import { getReleaseVariantPlan, parseBoolean } from "./release-artifacts.js";

const variant = process.env.RELEASE_VARIANT || process.argv[2];
if (!variant) {
  console.error("RELEASE_VARIANT or a positional variant argument is required");
  process.exit(1);
}

const signUpdater = parseBoolean(process.env.SIGN_UPDATER, false);
const plan = getReleaseVariantPlan(variant, { signUpdater });

if (plan.includeUpdaterArtifacts && !process.env.TAURI_SIGNING_PRIVATE_KEY) {
  console.error("TAURI_SIGNING_PRIVATE_KEY is required when SIGN_UPDATER=true");
  process.exit(1);
}

const tauriBinary =
  process.platform === "win32"
    ? path.join("node_modules", ".bin", "tauri.cmd")
    : path.join(".", "node_modules", ".bin", "tauri");

const args = ["build", "--ci"];
for (const configFile of plan.configFiles) {
  args.push("--config", configFile);
}

const result = spawnSync(tauriBinary, args, {
  stdio: "inherit",
  env: process.env
});

process.exit(result.status ?? 1);
