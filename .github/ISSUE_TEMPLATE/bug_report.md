---
name: Bug report
about: Report a defect in 900Project
title: "[Bug] "
labels: bug
assignees: ""
---

## Summary

Describe the problem clearly.

If this is a security or privacy issue, stop and follow `SECURITY.md` instead of posting exploit details, private workspace data, attachment blobs, secrets, or local absolute paths in a public issue.

## Environment

- Platform:
- App version:
- Workspace encrypted:
- Internet available at time of issue:

## Steps to Reproduce

1.
2.
3.

## Expected Behavior

What should have happened?

## Actual Behavior

What happened instead?

## Issue Reproduction Kit

If you exported a support bundle, prefer attaching the repo-owned issue kit:

```bash
npm run maintainer:issue-kit -- \
  --support-bundle /path/to/exported.support-bundle.json \
  --output-dir /path/to/issue-kit
```

- [ ] Attached `issue-summary.md`
- [ ] Attached `issue-reproduction-kit.json`
- [ ] Attached copied evidence files from `evidence/` when present
- [ ] Recorded any non-default `--include` categories that were needed
- [ ] No private workspace rows, attachment blobs, or secrets were added manually

## Impact Area

- [ ] Offline workflow
- [ ] Workspace open/create
- [ ] Export/import
- [ ] Timer/time tracking
- [ ] PDF export
- [ ] Performance
- [ ] Localization / RTL
- [ ] Packaging / installation

## Notes

Add logs, screenshots, or other context if available. Keep public attachments free of private workspace rows, attachment blobs, secrets, local absolute paths, and personal data.
