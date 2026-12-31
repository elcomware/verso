# Review 03 integration handoff

The [ledger](review-03.tsv) records 228 verified interaction states across both
themes on ss8/ui-review-03. All 456 reference frames were compared with distinct
application captures. See [implementation history](ss8-ui-review-03.md) by
screen group. Earlier partial counts and branch restrictions are historical.

## Required order

1. Re-fetch all heads and inspect outstanding branches. Integrate into a clean
   candidate from current main, preserving the OCI changes and both handoffs.
   Confirm workflows run untrusted checks on hosted infrastructure. Do not
   provision a runner, dispatch packages, publish, deploy or delete branches.
2. Validate the combined code with full checks, isolated acceptance, and desktop
   smoke testing. Fix and retest regressions before the reviewed merge.
3. Re-fetch and verify the candidate tree against main. Run
   `bash scripts/check-story-base.sh` on a clean checkout of main. Only after
   exit 0 start the [J01–J15 repair and retest cycle](review-03-after-ui.md).
   No story is a pass on the strength of UI work alone.

## Evidence

Use the owner's ignored Review 03 files in .local/design. From a current
all-feature production build with the loopback host, FFmpeg including Flite,
Go and a compatible Chromium, recreate the local evidence as needed.

```bash
mapfile -t suites < <(awk -F '\t' 'NR>1 {print $5}' docs/agent/checkpoints/review-03.tsv | sort -u)
STUDIO_RESULTS="$PWD/.local/design/evidence/tests" bash packaging/checks/acceptance.sh "${suites[@]}" &&
python3 scripts/review03-coverage.py --complete
```

The check verifies the ledger, reference map and distinct PNGs. It cannot
judge visual fidelity. Live data, actual project artwork, extended controls and
safer copy-based recovery differ from some mockups. Backup schedules run with
Verso open. Asset relocation excludes private packs, recordings and the database.
Provider and account checks used isolated fixtures. Mobile viewports and Linux
virtual displays cannot establish physical device performance or release readiness.

On GTK 3 with WebKit 4.1, build an isolated preview with
`VERSO_LINUX_GTK=3 bash packaging/build/review-linux.sh ui03-editor`.
GTK 4 remains the default. Never use an owner's real profile for test data.
