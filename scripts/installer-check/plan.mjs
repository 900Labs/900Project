import assert from "node:assert/strict";
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isReleaseVersionTag } from "../release/verify-release-version.js";

export const baselines = JSON.parse(readFileSync(new URL("./baselines.json", import.meta.url), "utf8"));

const packages = [
  ["deb", "linux", "900Project_VERSION_amd64.deb"],
  ["rpm", "linux", "900Project-VERSION-1.x86_64.rpm"],
  ["appimage", "linux", "900Project_VERSION_amd64.AppImage"],
  ["exe", "windows-online", "900Project_VERSION_x64-setup.exe"],
  ["msi", "windows-online", "900Project_VERSION_x64_en-US.msi"],
  ["exe-offline", "windows-offline", "900Project_VERSION_x64-setup-offline-webview2.exe"],
  ["msi-offline", "windows-offline", "900Project_VERSION_x64_en-US-offline-webview2.msi"]
];

export function stableVersion(tag) {
  // Native registrations and package versions must agree exactly with the app.
  assert.ok(isReleaseVersionTag(tag) && !/[-+]/.test(tag), "Expected a stable vMAJOR.MINOR.PATCH tag");
  return tag.slice(1);
}

function compareVersions(a, b) {
  const parts = b.split(".").map(Number);
  for (const [i, value] of a.split(".").entries()) {
    if (Number(value) !== parts[i]) return Number(value) - parts[i];
  }
  return 0;
}

export function variantFiles(variant, version) {
  return packages.filter(([, target]) => target === variant)
    .map(([, , template]) => template.replace("VERSION", version)).sort();
}

export function installerMatrix(tag, latestTag, replay = false) {
  const version = stableVersion(tag);
  const latest = stableVersion(latestTag);
  assert.ok(compareVersions(latest, "0.1.2") >= 0, "Missing a supported public release");
  assert.ok(compareVersions(version, latest) >= 0, "Candidate is older than the latest release");
  const cases = [
    ["fresh", "fresh", ""],
    ["legacy", "legacy", "0.1.0"],
    ["migration", "upgrade", "0.1.1"]
  ];
  if (latest !== version) cases.push(["upgrade", "upgrade", latest]);

  const include = packages.flatMap(([label, variant, template]) => {
    const name = (v) => template.replace("VERSION", v);
    for (const baseline of ["0.1.0", "0.1.1", latest]) {
      assert.match(baselines[baseline]?.hashes?.[name(baseline)] ?? "", /^[0-9a-f]{64}$/,
        "Pin all seven published SHA-256 values in baselines.json before testing");
      assert.equal(typeof baselines[baseline].signUpdater, "boolean", "Pin the updater mode");
    }
    return cases.map(([scenario, mode, oldVersion]) => ({
      id: label + "-" + scenario,
      os: variant === "linux" ? "ubuntu-24.04" : "windows-2022",
      variant, mode, version, oldVersion,
      oldSigned: oldVersion ? baselines[oldVersion].signUpdater : false,
      replaySigned: replay && baselines[latest].signUpdater,
      file: name(version),
      oldFile: oldVersion ? name(oldVersion) : ""
    }));
  });
  return { include };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_EVENT_NAME, GITHUB_OUTPUT, RELEASE_TAG, LATEST_TAG } = process.env;
  const replay = GITHUB_EVENT_NAME === "pull_request";
  const tag = replay ? LATEST_TAG : RELEASE_TAG;
  const matrix = installerMatrix(tag, LATEST_TAG, replay);
  appendFileSync(GITHUB_OUTPUT, "matrix=" + JSON.stringify(matrix) + "\n");
  console.log("Planned", matrix.include.length, replay ? "published" : "staged", "installer checks for", tag);
}
