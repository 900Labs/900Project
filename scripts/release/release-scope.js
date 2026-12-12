import fs from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { readOption } from "./cli-options.js";
import { RELEASE_VARIANTS } from "./release-artifacts.js";

const RUNNERS = {
  linux: "ubuntu-24.04",
  macos: "macos-15",
  "macos-intel": "macos-15-intel",
  "windows-online": "windows-2022",
  "windows-offline": "windows-2022"
};

// Use the requested scope, never the manifests that happened to arrive.
export function releaseVariantsForScope(releaseScope = "all") {
  if (releaseScope === "all") {
    return Object.keys(RELEASE_VARIANTS).sort();
  }
  if (releaseScope === "windows-linux") {
    return ["linux", "windows-offline", "windows-online"];
  }
  throw new Error(`Unknown release scope: ${releaseScope}`);
}

export function readReleaseScope(argv = process.argv, env = process.env) {
  // A bare flag is invalid even when the environment supplies a valid fallback.
  const fallback = argv.includes("--release-scope") ? "" : env.RELEASE_SCOPE ?? "all";
  const scope = readOption("release-scope", fallback, argv);
  releaseVariantsForScope(scope);
  return scope;
}

export function assertManifestVariants(manifests, releaseScope = "all") {
  if (!Array.isArray(manifests) || manifests.length === 0) {
    throw new Error("No release manifests were found");
  }
  const expected = releaseVariantsForScope(releaseScope);
  const variants = manifests.map((manifest) => manifest.variant).sort();
  if (variants.length !== expected.length || variants.some((name, i) => name !== expected[i])) {
    throw new Error(`Release manifests must include exactly these variants: ${expected.join(", ")}`);
  }
  return expected;
}

export function releaseMatrix(releaseScope, notarizeMacos) {
  if (!releaseScope) {
    throw new Error("A release scope is required for the build matrix");
  }
  const variants = releaseVariantsForScope(releaseScope);
  if (notarizeMacos && !variants.includes("macos")) {
    throw new Error("macOS notarization requires the all release scope");
  }
  return {
    include: variants.map((variant) => {
      if (!RUNNERS[variant]) {
        throw new Error(`No runner configured for ${variant}`);
      }
      return { variant, os: RUNNERS[variant] };
    })
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const matrix = releaseMatrix(process.env.RELEASE_SCOPE, process.env.NOTARIZE_MACOS === "true");
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${JSON.stringify(matrix)}\n`);
}
