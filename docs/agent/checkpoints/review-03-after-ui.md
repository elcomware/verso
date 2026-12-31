# Queued after Review 03 only

This is the owner's execution prompt. Do not interrupt the redesign to begin J01.
First reconcile all 228 rows, including earlier evidence, with the actual application
in both themes and all 456 references. Run scripts/review03-coverage.py with the
original captures present. A file count alone cannot establish behaviour or parity.
Keep unsupported capabilities and missing evidence open. Preserve the SS8 and
issue #13 baseline, native formats, collections and all customer data.

## Mandatory integration before J01

After Review 03, the owner authorises merging all remote branch work into main
before story verification. Preserve branches and both handoff backups. Never
force-push or delete refs. Re-fetch all heads. Run bash scripts/check-story-base.sh
to list outstanding tips. Already-contained branches need no duplicate merge.
At 42fc875, the review branch contains every other remote tip except the two
CI commits on claude/project-thread-y8o1yd. Recheck for new work.

Build a candidate from current main in a clean worktree. Merge outstanding
tips with ancestry intact. Resolve conflicts without dropping features. Inspect
workflow triggers and runner access before integration. Do not provision a
runner or deploy. Run the full repository checks, isolated UI acceptance,
native smoke checks and regression tests on the combined tree. Repair and
retest failures first. Respect branch protection and required reviews. Update
main only from this tested candidate, with no history rewrite. Re-fetch,
compare the tested tree to remote main, and run bash scripts/check-story-base.sh
from a clean checkout of that main. Require exit 0 and record the SHA, branch
snapshot and evidence before J01. A new outstanding tip reopens integration.

## Local Codex execution prompt

After UI completion and integration, read AGENTS.md and .local/design/qa-04/START-HERE.md.
Use the 12,965 proposed cases in Verso-User-Stories.md from the same directory.
The fix and retest rule below supersedes verification-only instructions in the kit,
including J14. No release, publication, client contact, account changes, push,
deployment or merge into main. Use disposable profiles and private test transports.

Build the 15 real projects J01 through J15 in order. Begin with the school invitation.
Use the actual application for authoring, editing, saving, reopening and exporting.
Inspect the actual output independently. Test keyboard, pointer, touch, EN/FR,
light and dark, large desktop, laptop, tablet and phone as applicable. Add local
stories for every newly discovered control, error path and missing capability.

For every defect or missing requirement, first reproduce it, retain the failing
evidence, find the shared cause and inspect sibling workflows. Implement the fix
across affected surfaces. Write regression coverage, rebuild as appropriate, repeat
the original interaction and retest related paths, history, persistence and output.
Failing tests, silent workarounds and features simulated only in a demo remain open.
Use REV-001 through REV-011 throughout. Review files of 1,000+ lines and smaller
mixed responsibilities, SOLID, DRY, KISS, YAGNI and appropriate GoF patterns.
Resolve AET from an authoritative project definition before applying it.
Measure time, memory and output quality on the actual target hardware.

Do not advance until this project works, every discovered issue is corrected and
retested, applicable stories have evidence, regressions pass and the deliverable
reopens correctly. For an external blocker continue independent work within this
project, record the precise dependency and keep the gate open. Never infer passes.

Use python3 stories.py show J01 and show EDU-001 from the kit directory.
Keep separate run ledgers for each build and variant under ignored .local/qa/.
Record original failures and new evidence after correction. Keep in-progress
and awaiting-retest IDs in the job checkpoint, never as passes. Track the next
ID, build, issue, evidence and commit after each batch. Commit locally. At session
end save an incremental git bundle outside the checkout and verify it against the
base. Keep private fixtures, credentials, logs and personal data out of Git.
