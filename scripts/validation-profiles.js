export const CONTRIBUTOR_VALIDATION_PROFILES = Object.freeze([
  {
    id: "docs-and-command-surface",
    owner: "contributor",
    title: "Docs and command-surface drift",
    scope:
      "Docs-only or command-surface updates that stay inside the public-safe contributor lane.",
    commands: Object.freeze([
      "npm run contributor:validation:sandbox",
      "npm run contributor:starter:check"
    ]),
    evidencePaths: Object.freeze([
      "JSON printed to stdout from `npm run contributor:validation:sandbox`",
      "JSON printed to stdout from `npm run contributor:starter:check`"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "codex-local-node-stall"
    ]),
    stopAndAsk: Object.freeze([
      "Do not widen maintainer-only command scope just to make docs easier."
    ]),
    ownerDocs: Object.freeze([
      "docs/contributors/starter-kit.md",
      "docs/contributors/validation-sandbox.md"
    ])
  },
  {
    id: "fixture-refresh",
    owner: "contributor",
    title: "Public fixture refresh and smoke",
    scope:
      "Repo-owned public fixture refreshes and smoke coverage for import or transfer evidence.",
    commands: Object.freeze([
      "npm run contributor:validation:sandbox",
      "npm run fixtures:transfer:refresh",
      "npm run fixtures:transfer:smoke"
    ]),
    evidencePaths: Object.freeze([
      "artifacts/transfer-fixtures/catalog.json"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "codex-local-node-stall"
    ]),
    stopAndAsk: Object.freeze([
      "Stop if the change needs a private workspace, bundle, or attachment blob."
    ]),
    ownerDocs: Object.freeze([
      "docs/contributors/validation-sandbox.md",
      "docs/process/transfer-fixtures.md"
    ])
  },
  {
    id: "evidence-rerun",
    owner: "contributor",
    title: "Public-safe evidence reruns",
    scope:
      "Regenerate or rerun public-safe evidence without entering maintainer-only recovery, release, or signing paths.",
    commands: Object.freeze([
      "npm run contributor:validation:sandbox",
      "npm run compatibility:matrix:run",
      "npm run performance:gates:run",
      "npm run maintainer:recovery:fixtures"
    ]),
    evidencePaths: Object.freeze([
      "artifacts/compatibility-matrix/report.json",
      "artifacts/performance-gates/report.json",
      "artifacts/recovery-incident-fixtures/report.json"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "codex-local-node-stall"
    ]),
    stopAndAsk: Object.freeze([
      "Stop before recovery drill, release, signing, notarization, or publish-state tooling."
    ]),
    ownerDocs: Object.freeze([
      "docs/contributors/validation-sandbox.md",
      "docs/process/compatibility-matrix.md",
      "docs/process/performance-gates.md",
      "docs/process/recovery-incident-fixtures.md"
    ])
  },
  {
    id: "closeout",
    owner: "contributor",
    title: "Baseline repo closeout",
    scope:
      "Run the full baseline verifier for a bounded change when the narrower profiles are not enough.",
    commands: Object.freeze(["./scripts/verify-local.sh"]),
    evidencePaths: Object.freeze([
      "JSON or console output from `./scripts/verify-local.sh`",
      "Failing step name, if any"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "verify-local-pnpm-runner",
      "verify-local-npm-exec-runner",
      "codex-local-node-stall",
      "ci-billing-blocked"
    ]),
    stopAndAsk: Object.freeze([
      "Do not bypass the baseline verifier for broad changes without maintainer agreement."
    ]),
    ownerDocs: Object.freeze([
      "docs/contributors/validation-sandbox.md",
      "docs/process/local-validation.md"
    ])
  }
]);

export const MAINTAINER_VALIDATION_PROFILES = Object.freeze([
  {
    id: "maintainer-evidence-freshness",
    owner: "maintainer",
    title: "Maintainer evidence freshness",
    scope:
      "Verify that maintainer docs, command names, artifact paths, and active-sprint status still match the current repo-owned contract.",
    commands: Object.freeze(["npm run maintainer:evidence:freshness"]),
    evidencePaths: Object.freeze([
      "JSON printed to stdout from `npm run maintainer:evidence:freshness`"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "codex-local-node-stall"
    ]),
    stopAndAsk: Object.freeze([
      "Do not turn the evidence-freshness route into a runtime smoke test or generic doc builder."
    ]),
    ownerDocs: Object.freeze([
      "docs/maintainers/evidence-freshness.md",
      "docs/maintainers/ops-kit.md"
    ])
  },
  {
    id: "maintainer-durability",
    owner: "maintainer",
    title: "Durability stewardship",
    scope:
      "Answer long-lived-workspace backup, restore-verification, and retention questions from repo-owned evidence.",
    commands: Object.freeze(["npm run maintainer:durability:check"]),
    evidencePaths: Object.freeze([
      "JSON printed to stdout from `npm run maintainer:durability:check`",
      "artifacts/recovery-drill/report.json",
      "artifacts/compatibility-matrix/report.json"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "codex-local-node-stall"
    ]),
    stopAndAsk: Object.freeze([
      "Keep portable-state durability separate from local machine troubleshooting."
    ]),
    ownerDocs: Object.freeze([
      "docs/process/durability-stewardship.md",
      "docs/process/recovery-durability-drill.md",
      "docs/process/compatibility-matrix.md",
      "docs/maintainers/issue-triage.md"
    ])
  },
  {
    id: "maintainer-temp-hygiene",
    owner: "maintainer",
    title: "Repo temp artifact hygiene",
    scope:
      "Report or clean repo-prefixed temp artifacts when disk pressure or stale verifier targets are the likely issue.",
    commands: Object.freeze(["npm run maintainer:temp-hygiene"]),
    evidencePaths: Object.freeze([
      "JSON printed to stdout from `npm run maintainer:temp-hygiene`"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "codex-local-node-stall"
    ]),
    stopAndAsk: Object.freeze([
      "Keep repo-prefixed temp cleanup separate from generic machine-cache cleanup or portable-state durability guidance."
    ]),
    ownerDocs: Object.freeze([
      "docs/process/temp-artifact-hygiene.md",
      "docs/process/local-validation.md",
      "docs/maintainers/issue-triage.md"
    ])
  },
  {
    id: "maintainer-repo-artifacts",
    owner: "maintainer",
    title: "Repo-local generated artifact hygiene",
    scope:
      "Report or clean generated repo-local evidence and release directories when checkout clutter or disk pressure stays inside the repo root.",
    commands: Object.freeze(["npm run maintainer:artifact-hygiene"]),
    evidencePaths: Object.freeze([
      "JSON printed to stdout from `npm run maintainer:artifact-hygiene`"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "codex-local-node-stall"
    ]),
    stopAndAsk: Object.freeze([
      "Keep repo-local generated artifact cleanup separate from tracked-content deletion, workspace-state cleanup, or generic source-tree surgery."
    ]),
    ownerDocs: Object.freeze([
      "docs/process/repo-artifact-hygiene.md",
      "docs/process/local-validation.md",
      "docs/maintainers/issue-triage.md"
    ])
  },
  {
    id: "maintainer-rotation",
    owner: "maintainer",
    title: "Maintainer rotation drill",
    scope:
      "Prove that a fresh maintainer can route the current evidence surface without relying on chat history.",
    commands: Object.freeze(["npm run maintainer:rotation:drill"]),
    evidencePaths: Object.freeze([
      "JSON printed to stdout from `npm run maintainer:rotation:drill`"
    ]),
    environmentCaveatIds: Object.freeze([
      "fresh-clone-dependencies",
      "codex-local-node-stall"
    ]),
    stopAndAsk: Object.freeze([
      "Do not treat the drill as evidence that release publication or workspace recovery already succeeded."
    ]),
    ownerDocs: Object.freeze([
      "docs/maintainers/rotation-drill.md",
      "docs/maintainers/handoff-pack.md",
      "docs/maintainers/ops-kit.md"
    ])
  }
]);

export const VALIDATION_RECEIPT_CAVEATS = Object.freeze({
  "fresh-clone-dependencies":
    "Fresh clones need dependencies installed before Node-based validation commands can run.",
  "verify-local-pnpm-runner":
    "Baseline validation used `VERIFY_FRONTEND_RUNNER=pnpm` to stay on the reviewed package-runner path for this environment.",
  "verify-local-npm-exec-runner":
    "Baseline validation used `VERIFY_FRONTEND_RUNNER=npm-exec` because the local-binary path was not the stable route in this environment.",
  "codex-local-node-stall":
    "The Codex desktop environment can leave local Node-based frontend validation silent or stalled; when that happens, use a normal terminal or CI as the authoritative proof surface and record that caveat explicitly.",
  "ci-billing-blocked":
    "GitHub Actions can fail before runner startup for external billing reasons; on the closeout receipt path, use the local proof surfaces and record this caveat explicitly."
});

export const VALIDATION_RECEIPT_PROFILES = Object.freeze([
  ...CONTRIBUTOR_VALIDATION_PROFILES,
  ...MAINTAINER_VALIDATION_PROFILES
]);

export function getValidationReceiptProfile(profileId) {
  return VALIDATION_RECEIPT_PROFILES.find((profile) => profile.id === profileId) ?? null;
}

export function listValidationReceiptProfiles() {
  return VALIDATION_RECEIPT_PROFILES.map((profile) => ({
    id: profile.id,
    owner: profile.owner,
    title: profile.title,
    commands: [...profile.commands]
  }));
}
