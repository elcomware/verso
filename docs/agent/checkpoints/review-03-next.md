# Review 03 integration handoff

The [ledger](review-03.tsv) records 228 verified interaction states across both
themes on ss8/ui-review-03. All 456 reference frames were compared with distinct
application captures. See [implementation history](ss8-ui-review-03.md) by
screen group. Earlier partial counts and branch restrictions are historical.

## Candidate tested on 31 December 2026

Candidate `integration/ss8-review-03` includes main `f7b26a4`, SS8 UI
`566dbd4` and the OCI work `e25ddc9` through ancestry-preserving merges.
All other tips in the 13-branch snapshot were ancestors. Both handoffs remain.
The first pass used `1b7201a`. All 65 suites mapped by the ledger ran again
on `a4cf3bf`. At `fdabe9e` a replay passed 64 suites, then an overlapping rebuild
removed a preview while the welcome test was reading it. The welcome test
passed on a stable build. Keep dist intact throughout browser testing. Recheck
all remote heads at merge.

- Full local checks passed with 635 frontend tests, TypeScript and Vite, Go
  domain, server and pure Go tests, vet, asset, release-hold and documentation
  checks. The integration run also exercised Go race and commercial builds.
- 258 isolated acceptance suites passed across the initial run and targeted
  retests. 205 passed initially. All 53 failures were resolved and rerun.
  That pass included 76 repeat suites. The extra cross-engine rehearsal
  checked English and French title geometry and decoded PNGs in Firefox and
  Chromium without WebGL. This is cumulative evidence across tested increments.
- Replaced 84 undersized captures with fresh renders at the reference pixel
  density. The coverage check requires the exact width and height for each
  of the 456 images. Each image is a distinct capture of a running app.
- Regression checks cover the full failed-delivery action, loaded planner
  previews, the plan selector and both rows of the phone design tools in
  English and French at 320, 360, 390 and 430 pixels. Video inspector tests
  exercise all four modes, language changes, accessible names and sliders.
  Repeat the French video, writing, design and publishing interactions
  with `STUDIO_TEST_THEME=dark bash packaging/checks/acceptance.sh ribbon-locales`.
  The monitor and media toolbar fit checks span eight widths from 320 to 1440.
- The French GTK 3 preview exposed a blank Whiteboard project opening in
  Edit. Blank videos now preserve the chosen format through the existing
  creativeMode field. The blank-video-modes suite checks 20 independently
  created and reopened documents across both languages and themes, including
  a changed shelf filter. Native and frontend validation both reject video
  modes on posters. The new suite is additional to the earlier 258.
- The 39 packaged sample documents survived 312 offline archive round trips
  and 328 renders. Independent media references, damaged imports, restored
  copies, local account isolation, refusal of a fourth device, interrupted transfer
  and twelve-track audio recovery have dedicated tests. To repeat extended
  transfers, set `STUDIO_TEST_SOURCES=1` for the accounts suite.
- Reproduced a phone file-picker cancellation on resume. Empty inbox reads
  no longer invalidate the active selection. The Android bridge simulation
  retested JPEG import, a damaged file and a stale picker after navigation.
- Native Linux GTK 3 under Xvfb produced identical 1080 × 1350 French PNGs
  from both themes. The 9-second whiteboard H.264 receipt was fully decoded
  at 480 × 270 and 24 fps. Native tests also covered interrupted asset-folder
  access and recovery. The latest build showed the French export tooltip
  on both themes. Shipping rights, hardware and live services remain separate.

## Next step

If the candidate is outside main, check the PR, its checks and all remote heads.
Merge with history intact only after clearing failures. Never force push,
delete refs, provision a runner or request a release. If main already includes
the candidate, skip that merge. Confirm the tested tree against the merged
main, then run `bash scripts/check-story-base.sh` in a clean checkout of main.
Record the exact SHA, remote snapshot and result privately. Only after a zero
exit start the [J01–J15 repair and retest cycle](review-03-after-ui.md).
None of the 12,965 proposed scenarios inherit a pass from this work.

## Evidence

Use the owner's ignored Review 03 files in .local/design. From a current
all-feature production build with the loopback host, FFmpeg including Flite,
Go and a compatible Chromium, recreate the local evidence as needed.

```bash
mapfile -t suites < <(awk -F '\t' 'NR>1 {print $5}' docs/agent/checkpoints/review-03.tsv | sort -u)
STUDIO_RESULTS="$PWD/.local/design/evidence/tests" bash packaging/checks/acceptance.sh "${suites[@]}" &&
python3 scripts/review03-coverage.py --complete
```

The check verifies the ledger, reference map, resolution and distinct PNGs. It cannot
judge visual fidelity. Live data, actual project artwork, extended controls and
safer copy-based recovery differ from some mockups. Design retains a denser
tool rail and page strip, a centered font dialog, and inspector-based colour
controls. Verification records functional state correspondence, not pixel
identity. Backup schedules run with Verso open.
Asset relocation excludes private packs, recordings and the database.
Provider and account checks used isolated fixtures. Mobile viewports and Linux
virtual displays cannot establish physical device performance or release readiness.

On GTK 3 with WebKit 4.1, build an isolated preview with
`VERSO_LINUX_GTK=3 bash packaging/build/review-linux.sh ui03-editor`.
GTK 4 remains the default. Never use an owner's real profile for test data.
