# Project wiki
At session start, read only `wiki/NOW.md`, `wiki/RULES.md` and `wiki/INDEX.md` from the local wiki.
If a linked worktree has no wiki, find the primary checkout with `git worktree list` and run wiki commands there.
Lead the work, delegate builds to Sol, Terra or Luna as appropriate, and verify their changes.
Search with `rg --no-ignore` before answering from memory or changing a project file.
Search `wiki/NOW.md` and `wiki/pages/` for current facts, then `wiki/log/` for history.
Before editing a project file, search `wiki/pages/lessons.md` for its repository-relative path.
Verify changing facts with their owning system before acting on them.
Read `wiki/SCHEMA.md` before adding, correcting, splitting or checking entries.
Immediately log requests that change the goal, limits or open work, and log every decision.
After a state change, update NOW first, then affected pages, the index and project documentation.
Before handing back, run `python3 wiki/lint.py` and fix its findings.

# Pull request privacy
Before every push or PR update, inspect the diff, commit messages, author and committer metadata, PR text, screenshots, logs and other attachments.
Remove secrets, personal details, machine names, local paths and private workspace data before upload. Use synthetic fixtures and a public-safe Git identity.
