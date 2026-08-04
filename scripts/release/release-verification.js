import fs from "node:fs";
import path from "node:path";

import {
  RELEASE_VARIANTS,
  assertNoSymlinkComponents,
  classifyBundleArtifact,
  createUpdaterReleaseManifest,
  getReleaseVariantPlan,
  loadReleaseManifests,
  sha256File,
  validateStagedFileName
} from "./release-artifacts.js";

function stableJson(value) {
  return JSON.stringify(value);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function expectedReleaseVariants() {
  return Object.keys(RELEASE_VARIANTS).sort();
}

export function verifyReleaseManifests(manifests, { releaseTag, signUpdater = false }) {
  if (!Array.isArray(manifests) || manifests.length === 0) {
    throw new Error("No release manifests were found");
  }

  const expectedVariants = expectedReleaseVariants();
  const actualVariants = manifests.map((manifest) => manifest.variant).sort();
  if (stableJson(actualVariants) !== stableJson(expectedVariants)) {
    throw new Error(
      `Release manifests must include exactly these variants: ${expectedVariants.join(", ")}`
    );
  }

  let totalArtifacts = 0;
  const expectedUpdaterTargets = new Set();
  const actualUpdaterTargets = new Set();
  for (const manifest of manifests) {
    const plan = getReleaseVariantPlan(manifest.variant, { signUpdater });
    if (plan.includeUpdaterArtifacts) {
      expectedUpdaterTargets.add(plan.updaterTarget);
    }
    if (manifest.release_tag !== releaseTag) {
      throw new Error(
        `Manifest ${manifest.variant} has release tag ${manifest.release_tag}; expected ${releaseTag}`
      );
    }

    if (manifest.platform !== plan.platform) {
      throw new Error(
        `Manifest ${manifest.variant} has platform ${manifest.platform}; expected ${plan.platform}`
      );
    }

    if ((manifest.windows_flavor ?? null) !== plan.windowsFlavor) {
      throw new Error(
        `Manifest ${manifest.variant} has windows_flavor ${manifest.windows_flavor}; expected ${plan.windowsFlavor}`
      );
    }

    if (Boolean(manifest.include_updater_artifacts) !== plan.includeUpdaterArtifacts) {
      throw new Error(
        `Manifest ${manifest.variant} include_updater_artifacts does not match the release plan`
      );
    }

    if (!Array.isArray(manifest.artifacts) || manifest.artifacts.length === 0) {
      throw new Error(`Manifest ${manifest.variant} does not list any artifacts`);
    }

    let standardCount = 0;
    let updaterBundleCount = 0;
    let updaterSignatureCount = 0;
    const seenStagedNames = new Set();
    const artifactsByName = new Map();

    for (const artifact of manifest.artifacts) {
      totalArtifacts += 1;

      if ((artifact.variant ?? manifest.variant) !== manifest.variant) {
        throw new Error(
          `Artifact ${artifact.staged_file_name} does not match manifest variant ${manifest.variant}`
        );
      }

      if ((artifact.platform ?? manifest.platform) !== manifest.platform) {
        throw new Error(
          `Artifact ${artifact.staged_file_name} does not match manifest platform ${manifest.platform}`
        );
      }

      if ((artifact.windows_flavor ?? null) !== (manifest.windows_flavor ?? null)) {
        throw new Error(
          `Artifact ${artifact.staged_file_name} does not match manifest windows flavor`
        );
      }

      if (!artifact.staged_file_name) {
        throw new Error(`Manifest ${manifest.variant} contains an artifact without staged_file_name`);
      }
      validateStagedFileName(artifact.staged_file_name);
      if (artifact.subject_staged_file_name) {
        validateStagedFileName(
          artifact.subject_staged_file_name,
          "subject_staged_file_name"
        );
      }
      if (
        manifest.variant === "windows-offline" &&
        !artifact.staged_file_name.includes("-offline-webview2")
      ) {
        throw new Error(
          `Offline Windows artifact ${artifact.staged_file_name} must include the -offline-webview2 suffix`
        );
      }
      const classification = classifyBundleArtifact(
        artifact.source_relative_path || artifact.file_name || artifact.staged_file_name,
        plan
      );
      if (
        !classification ||
        classification.kind !== artifact.kind ||
        classification.fileName !== artifact.file_name ||
        classification.stagedFileName !== artifact.staged_file_name ||
        classification.updaterTarget !== (artifact.updater_target ?? null)
      ) {
        throw new Error(
          `Artifact ${artifact.staged_file_name} does not match the ${manifest.variant} release classification`
        );
      }

      if (seenStagedNames.has(artifact.staged_file_name)) {
        throw new Error(
          `Manifest ${manifest.variant} contains duplicate staged file ${artifact.staged_file_name}`
        );
      }

      seenStagedNames.add(artifact.staged_file_name);
      artifactsByName.set(artifact.staged_file_name, artifact);

      if (!/^[a-f0-9]{64}$/.test(artifact.sha256 ?? "")) {
        throw new Error(
          `Artifact ${artifact.staged_file_name} in ${manifest.variant} is missing a valid sha256`
        );
      }

      if (!Number.isInteger(artifact.size_bytes) || artifact.size_bytes <= 0) {
        throw new Error(
          `Artifact ${artifact.staged_file_name} in ${manifest.variant} is missing a valid size`
        );
      }

      switch (artifact.kind) {
        case "standard-bundle":
          standardCount += 1;
          if (!plan.includeUpdaterArtifacts && artifact.updater_target !== null) {
            throw new Error(
              `Artifact ${artifact.staged_file_name} unexpectedly carries updater metadata`
            );
          }
          break;
        case "updater-bundle":
          updaterBundleCount += 1;
          if (artifact.updater_target !== plan.updaterTarget) {
            throw new Error(
              `Updater bundle ${artifact.staged_file_name} has target ${artifact.updater_target}; expected ${plan.updaterTarget}`
            );
          }
          break;
        case "updater-signature":
          updaterSignatureCount += 1;
          if (artifact.updater_target !== plan.updaterTarget) {
            throw new Error(
              `Updater signature ${artifact.staged_file_name} has target ${artifact.updater_target}; expected ${plan.updaterTarget}`
            );
          }
          if (!artifact.subject_staged_file_name) {
            throw new Error(
              `Updater signature ${artifact.staged_file_name} is missing subject_staged_file_name`
            );
          }
          actualUpdaterTargets.add(artifact.updater_target);
          break;
        default:
          throw new Error(
            `Artifact ${artifact.staged_file_name} in ${manifest.variant} has unsupported kind ${artifact.kind}`
          );
      }

    }

    const updaterSubjects = manifest.artifacts.filter(
      (artifact) =>
        plan.includeUpdaterArtifacts &&
        artifact.kind !== "updater-signature" &&
        artifact.updater_target === plan.updaterTarget
    );
    const signatures = manifest.artifacts.filter(
      (artifact) => artifact.kind === "updater-signature"
    );
    const signatureBySubject = new Map();
    for (const signature of signatures) {
      const subjectName = signature.subject_staged_file_name;
      const subject = artifactsByName.get(subjectName);
      if (!subject || subject.kind === "updater-signature") {
        throw new Error(
          `Updater signature ${signature.staged_file_name} has a missing or invalid subject ${subjectName}`
        );
      }
      if (
        signature.staged_file_name !== `${subjectName}.sig` ||
        signature.file_name !== `${subject.file_name}.sig`
      ) {
        throw new Error(
          `Updater signature ${signature.staged_file_name} must be named exactly ${subjectName}.sig`
        );
      }
      if (
        signature.updater_target !== subject.updater_target ||
        signature.variant !== subject.variant ||
        signature.platform !== subject.platform
      ) {
        throw new Error(
          `Updater signature ${signature.staged_file_name} does not match its subject variant/platform/target`
        );
      }
      if (signatureBySubject.has(subjectName)) {
        throw new Error(`Updater subject has duplicate signatures: ${subjectName}`);
      }
      signatureBySubject.set(subjectName, signature);
    }
    for (const subject of updaterSubjects) {
      if (!signatureBySubject.has(subject.staged_file_name)) {
        throw new Error(
          `Updater subject is missing its exact signature: ${subject.staged_file_name}`
        );
      }
    }
    if (!plan.includeUpdaterArtifacts && signatures.length > 0) {
      throw new Error(`Manifest ${manifest.variant} contains unexpected updater signatures`);
    }

    if (standardCount === 0) {
      throw new Error(`Manifest ${manifest.variant} is missing standard bundle artifacts`);
    }

    if (plan.includeUpdaterArtifacts && updaterSignatureCount === 0) {
      throw new Error(`Manifest ${manifest.variant} is missing updater signature artifacts`);
    }

    if (plan.platform === "macos" && plan.includeUpdaterArtifacts && updaterBundleCount === 0) {
      throw new Error(`Manifest ${manifest.variant} is missing the updater app.tar.gz bundle`);
    }
  }

  if (
    stableJson([...actualUpdaterTargets].sort()) !==
    stableJson([...expectedUpdaterTargets].sort())
  ) {
    throw new Error(
      `Updater signature targets must exactly match signed variants: ${[...expectedUpdaterTargets].sort().join(", ")}`
    );
  }

  return {
    totalArtifacts,
    variants: actualVariants
  };
}

export function verifyPublishedAssetFiles(manifests, assetDirectory) {
  let verifiedArtifacts = 0;
  for (const manifest of manifests) {
    for (const artifact of manifest.artifacts) {
      const stagedPath = path.join(assetDirectory, artifact.staged_file_name);
      if (!fs.existsSync(stagedPath)) {
        throw new Error(`Published asset is missing: ${artifact.staged_file_name}`);
      }

      const stats = fs.lstatSync(stagedPath);
      if (!stats.isFile() || stats.isSymbolicLink()) {
        throw new Error(`Published asset is not a regular file: ${artifact.staged_file_name}`);
      }
      if (stats.size !== artifact.size_bytes) {
        throw new Error(
          `Published asset ${artifact.staged_file_name} has size ${stats.size}; expected ${artifact.size_bytes}`
        );
      }

      const digest = sha256File(stagedPath);
      if (digest !== artifact.sha256) {
        throw new Error(
          `Published asset ${artifact.staged_file_name} has sha256 ${digest}; expected ${artifact.sha256}`
        );
      }

      verifiedArtifacts += 1;
    }
  }

  return { verifiedArtifacts };
}

export function verifyReleaseIndexFile(manifests, { assetDirectory, releaseTag }) {
  const releaseIndexPath = path.join(assetDirectory, "release-index.json");
  if (!fs.existsSync(releaseIndexPath)) {
    throw new Error("release-index.json is missing from the published asset directory");
  }

  const payload = readJson(releaseIndexPath);
  if (payload.release_tag !== releaseTag) {
    throw new Error(
      `release-index.json has release tag ${payload.release_tag}; expected ${releaseTag}`
    );
  }

  if (!Array.isArray(payload.manifests)) {
    throw new Error("release-index.json is missing the manifests array");
  }

  if (stableJson(payload.manifests) !== stableJson(manifests)) {
    throw new Error("release-index.json does not match the staged per-variant manifests");
  }
}

export function verifyUpdaterManifestFile(
  manifests,
  { assetDirectory, releaseTag, repo, signUpdater = false, notes = "" }
) {
  const latestJsonPath = path.join(assetDirectory, "latest.json");
  const hasLatest = fs.existsSync(latestJsonPath);

  if (!signUpdater) {
    if (hasLatest) {
      throw new Error("latest.json is present even though SIGN_UPDATER=false");
    }

    return {
      updaterEnabled: false,
      updaterTargets: []
    };
  }

  if (!repo) {
    throw new Error("GITHUB_REPOSITORY is required when SIGN_UPDATER=true");
  }

  if (!hasLatest) {
    throw new Error("latest.json is missing even though SIGN_UPDATER=true");
  }

  const actual = readJson(latestJsonPath);
  const expected = createUpdaterReleaseManifest(manifests, {
    releaseTag,
    repo,
    notes,
    assetDirectory
  });

  if (actual.version !== expected.version) {
    throw new Error(`latest.json has version ${actual.version}; expected ${expected.version}`);
  }

  if ((actual.notes ?? undefined) !== (expected.notes ?? undefined)) {
    throw new Error("latest.json notes do not match the expected release notes payload");
  }

  if (stableJson(actual.platforms) !== stableJson(expected.platforms)) {
    throw new Error("latest.json platforms do not match the staged updater artifacts");
  }

  if (typeof actual.pub_date !== "string" || Number.isNaN(Date.parse(actual.pub_date))) {
    throw new Error("latest.json is missing a valid pub_date");
  }

  return {
    updaterEnabled: true,
    updaterTargets: Object.keys(actual.platforms).sort()
  };
}

export function verifyPublishedRelease({
  downloadsRoot,
  assetDirectory,
  releaseTag,
  repo,
  signUpdater = false,
  notes = ""
}) {
  if (!downloadsRoot) {
    throw new Error("downloadsRoot is required");
  }

  if (!assetDirectory) {
    throw new Error("assetDirectory is required");
  }

  if (!releaseTag) {
    throw new Error("releaseTag is required");
  }
  assertNoSymlinkComponents(downloadsRoot);
  assertNoSymlinkComponents(assetDirectory);

  const manifests = loadReleaseManifests(downloadsRoot);
  const manifestSummary = verifyReleaseManifests(manifests, { releaseTag, signUpdater });
  const assetSummary = verifyPublishedAssetFiles(manifests, assetDirectory);
  verifyReleaseIndexFile(manifests, { assetDirectory, releaseTag });
  const updaterSummary = verifyUpdaterManifestFile(manifests, {
    assetDirectory,
    releaseTag,
    repo,
    signUpdater,
    notes
  });

  return {
    variantCount: manifests.length,
    artifactCount: assetSummary.verifiedArtifacts,
    variants: manifestSummary.variants,
    updaterEnabled: updaterSummary.updaterEnabled,
    updaterTargets: updaterSummary.updaterTargets
  };
}
