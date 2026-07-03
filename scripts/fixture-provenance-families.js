function freezeFamily(family) {
  return Object.freeze({
    ...family,
    artifactPaths: Object.freeze([...family.artifactPaths]),
    canonicalDocs: Object.freeze([...family.canonicalDocs]),
    ownerCommands: Object.freeze([...family.ownerCommands]),
    refreshTriggers: Object.freeze([...family.refreshTriggers]),
    stopAndAsk: Object.freeze([...family.stopAndAsk])
  });
}

export const FIXTURE_PROVENANCE_FAMILIES = Object.freeze([
  freezeFamily({
    id: "transfer-fixtures",
    title: "Transfer fixture library",
    summary:
      "Public import, attachment-review, and repair fixtures generated from repo-owned Rust code.",
    provenanceClassification: "synthetic",
    sprintIntroduced: 40,
    artifactPaths: [
      "artifacts/transfer-fixtures",
      "artifacts/transfer-fixtures/catalog.json"
    ],
    ownerCommands: [
      "npm run fixtures:transfer:refresh",
      "npm run fixtures:transfer:smoke"
    ],
    canonicalDocs: [
      "docs/process/transfer-fixtures.md",
      "docs/contributors/validation-sandbox.md"
    ],
    refreshCadence:
      "Refresh whenever import/export, attachment review, or repair contracts change materially.",
    refreshTriggers: [
      "bundle import or export behavior changed",
      "attachment conflict or preview behavior changed",
      "a new public transfer scenario was added"
    ],
    safeRetention:
      "Safe to regenerate and replace; do not hand-edit generated fixture files by convenience.",
    stopAndAsk: [
      "Stop if reproducing the case would require a private workspace, bundle, or attachment blob."
    ]
  }),
  freezeFamily({
    id: "performance-gates",
    title: "Performance gate harness",
    summary:
      "Repo-owned large-workspace, import-conflict, preview, and export evidence generated from the Rust harness.",
    provenanceClassification: "synthetic",
    sprintIntroduced: 42,
    artifactPaths: [
      "artifacts/performance-gates",
      "artifacts/performance-gates/catalog.json",
      "artifacts/performance-gates/report.json"
    ],
    ownerCommands: [
      "npm run performance:gates:refresh",
      "npm run performance:gates:run"
    ],
    canonicalDocs: [
      "docs/process/performance-gates.md",
      "docs/process/local-validation.md"
    ],
    refreshCadence:
      "Refresh after large-query, preview, export, or threshold changes, even when the sprint is not formally about performance.",
    refreshTriggers: [
      "task or export workload shape changed",
      "preview-path latency boundary changed",
      "documented threshold values changed"
    ],
    safeRetention:
      "Keep the latest report long enough to compare regressions, but replace stale harness output once a reviewed rerun exists.",
    stopAndAsk: [
      "Do not widen this harness into generic UI telemetry without a narrower maintainer contract."
    ]
  }),
  freezeFamily({
    id: "compatibility-matrix",
    title: "Compatibility matrix",
    summary:
      "Generated support-policy evidence for historical workspace migrations and `.900proj` bundle schemas.",
    provenanceClassification: "synthetic",
    sprintIntroduced: 46,
    artifactPaths: [
      "artifacts/compatibility-matrix",
      "artifacts/compatibility-matrix/report.json"
    ],
    ownerCommands: ["npm run compatibility:matrix:run"],
    canonicalDocs: [
      "docs/process/compatibility-matrix.md",
      "docs/process/local-validation.md"
    ],
    refreshCadence:
      "Refresh whenever migrations, bundle manifests, or supported historical cases change.",
    refreshTriggers: [
      "schema or migration behavior changed",
      "bundle manifest or import compatibility changed",
      "supported or unsupported policy text changed"
    ],
    safeRetention:
      "Retain the latest report with the durable evidence set, but replace older reports once a newer reviewed compatibility baseline exists.",
    stopAndAsk: [
      "Do not infer downgrade support from generated lower-version cases without updating the explicit support policy."
    ]
  }),
  freezeFamily({
    id: "recovery-drill",
    title: "Recovery and durability drill",
    summary:
      "Maintainer recovery classification output that composes backup, import, compatibility, integrity, and explicit repair boundaries.",
    provenanceClassification: "derived-local",
    sprintIntroduced: 51,
    artifactPaths: [
      "artifacts/recovery-drill",
      "artifacts/recovery-drill/report.json",
      "artifacts/recovery-drill/compatibility-matrix/report.json"
    ],
    ownerCommands: ["npm run maintainer:recovery:drill"],
    canonicalDocs: [
      "docs/process/recovery-durability-drill.md",
      "docs/process/durability-stewardship.md"
    ],
    refreshCadence:
      "Refresh after backup, import, integrity-audit, compatibility, or allowed-repair boundaries change.",
    refreshTriggers: [
      "recovery step ordering changed",
      "repairable finding boundaries changed",
      "durability guidance changed"
    ],
    safeRetention:
      "Retain the current report as the active recovery baseline, but do not treat drill artifacts as workspace backups.",
    stopAndAsk: [
      "Stop before widening the drill into undocumented auto-heal or generic filesystem repair behavior."
    ]
  }),
  freezeFamily({
    id: "recovery-incident-fixtures",
    title: "Recovery incident fixtures",
    summary:
      "Public-safe replay packs derived from the recovery drill with copied scenario evidence plus sanitized incident metadata.",
    provenanceClassification: "copied-and-derived",
    sprintIntroduced: 54,
    artifactPaths: [
      "artifacts/recovery-incident-fixtures",
      "artifacts/recovery-incident-fixtures/report.json"
    ],
    ownerCommands: ["npm run maintainer:recovery:fixtures"],
    canonicalDocs: [
      "docs/process/recovery-incident-fixtures.md",
      "docs/process/recovery-durability-drill.md"
    ],
    refreshCadence:
      "Refresh whenever the recovery drill scenarios, classifications, or copied public-safe artifact paths change.",
    refreshTriggers: [
      "recovery drill report changed",
      "scenario classifications changed",
      "sanitized replay-pack metadata changed"
    ],
    safeRetention:
      "Retain only the public-safe replay pack needed for contributor or reviewer handoff; replace older incident packs once the owning drill changed.",
    stopAndAsk: [
      "Do not copy live workspace databases, attachment blobs, or maintainer-local absolute paths into incident packs."
    ]
  }),
  freezeFamily({
    id: "release-evidence-ledger",
    title: "Release evidence ledger",
    summary:
      "Machine-readable release evidence that points at staged manifests, verified publish assets, and supporting transfer-fixture proof.",
    provenanceClassification: "derived-local",
    sprintIntroduced: 41,
    artifactPaths: ["release-publish/release-evidence-ledger.json"],
    ownerCommands: [
      "npm run release:ledger",
      "npm run release:publish:assets",
      "npm run release:verify:publish"
    ],
    canonicalDocs: [
      "docs/process/release.md",
      "docs/process/release-rollback-drill.md"
    ],
    refreshCadence:
      "Refresh on every reviewed release rehearsal, publish verification rerun, or rollback recovery path that changes release evidence.",
    refreshTriggers: [
      "staged release artifacts changed",
      "publish verification output changed",
      "rollback or updater manifest recovery changed"
    ],
    safeRetention:
      "Retain with the reviewed release handoff until superseded by a newer release baseline; do not treat it as a substitute for the published assets themselves.",
    stopAndAsk: [
      "Stop if the path needs secret-bearing release environment state rather than the documented public-safe evidence surface."
    ]
  }),
  freezeFamily({
    id: "release-witness-pack",
    title: "Release witness pack",
    summary:
      "Public-safe copied and derived release-provenance folder built from the ledger, publish assets, boundary report, and optional GitHub release snapshot.",
    provenanceClassification: "copied-and-derived",
    sprintIntroduced: 50,
    artifactPaths: [
      "release-witness",
      "release-witness/release-witness.json"
    ],
    ownerCommands: [
      "npm run release:witness -- --ledger-path <path> --output-dir <dir>"
    ],
    canonicalDocs: [
      "docs/process/release-witness-pack.md",
      "docs/process/release.md"
    ],
    refreshCadence:
      "Refresh whenever the release evidence ledger, publish artifacts, or review handoff boundary changes.",
    refreshTriggers: [
      "release evidence ledger changed",
      "publish directory contents changed",
      "review handoff now needs GitHub release snapshot evidence"
    ],
    safeRetention:
      "Retain only the witness pack that matches the reviewed release state; replace older witness folders once a new audited pack exists.",
    stopAndAsk: [
      "Do not widen the witness pack into a secret-bearing release archive or a private credential dump."
    ]
  }),
  freezeFamily({
    id: "validation-receipts",
    title: "Validation receipts",
    summary:
      "Machine-readable validation handoff records for contributor and maintainer proof surfaces and environment caveats.",
    provenanceClassification: "derived-local",
    sprintIntroduced: 57,
    artifactPaths: ["artifacts/validation-receipts"],
    ownerCommands: [
      "npm run maintainer:validation:receipt -- --profile <id> --output-path <path>"
    ],
    canonicalDocs: [
      "docs/process/validation-receipts.md",
      "docs/process/local-validation.md"
    ],
    refreshCadence:
      "Refresh whenever validation profiles, closeout expectations, or environment caveat handling changes.",
    refreshTriggers: [
      "validation command surface changed",
      "closeout checklist changed",
      "review handoff depends on a new caveat or evidence path"
    ],
    safeRetention:
      "Retain the receipt that matches the reviewed branch or merge closeout, but replace stale receipts once the underlying validation contract changes.",
    stopAndAsk: [
      "Do not treat the receipt as proof that commands executed successfully without the named artifacts or command output."
    ]
  })
]);

export function getFixtureProvenanceFamily(familyId) {
  return FIXTURE_PROVENANCE_FAMILIES.find((family) => family.id === familyId) ?? null;
}

export function listFixtureProvenanceFamilies() {
  return FIXTURE_PROVENANCE_FAMILIES.map((family) => ({
    id: family.id,
    title: family.title,
    provenanceClassification: family.provenanceClassification,
    ownerCommands: [...family.ownerCommands]
  }));
}
