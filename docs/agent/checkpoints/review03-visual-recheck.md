# Review 03 — visual recheck (paused)

[Detailed continuation handoff](../REVIEW03-HANDOFF.md) · [Portable ledger](review03-recheck-status.tsv).

Branch: review03/visual-recheck. Base: GitHub main fd5ddfb31e63eb553a1337a3520e8f50e2f74994. J01 and the story programme remain paused. The historical “verified” rows in [review-03.tsv](review-03.tsv) are not visual sign-off.

## Evidence

Local only, under [.local/recheck](../../../.local/recheck/). Do not ship reference art, test profiles or screenshots.

- [Comparison viewer](../../../.local/recheck/index.html): approved reference beside baseline; select revision where available. [Baseline manifest](../../../.local/recheck/base/provenance.txt) records the revision and served asset hashes. Built the server-tagged executable and production frontend, not the pre-existing development executable.
- [Capture ledger](../../../.local/recheck/base/capture-ledger.tsv): 228 states, 456 distinct reference-sized captures. All 65 mapped interaction suites passed after retries. Rechecked offline suites with isolated main assets and accounts with the main executable. Run `python3 scripts/review03-coverage.py --complete --evidence .local/recheck/base` for integrity only.
- [Paired comparison measurements](../../../.local/recheck/base/comparison.tsv), [group-level triage](../../../.local/recheck/observations.tsv) and [revision retests](../../../.local/recheck/retests.tsv). Differences include fixture content; neither image distance nor a passing test establishes visual acceptance.

## Priority corrections

Desktop chrome, panel widths, rulers, magnification, font chooser and timeline sizing. Verified 23 viewports per editor, docking and native controls with mock host.

First [build](../../../.local/recheck/checked/provenance.txt): 32 suites passed. The [priority comparison](../../../.local/recheck/checked/comparison.tsv) covers all 57 section 04/06 states in both themes. Fixed 12-track overlap under the pinned scene row; verified pointer, reset, keyboard maximum and visibility of all tracks.

## Inspector and clip pass

[Build hashes](../../../.local/recheck/ribbon/provenance.txt) cover the rebuilt executable, served index and 157 JS/CSS assets. All 13 targeted suites and quick checks (639 frontend tests and Go domain checks) passed. [38 fresh pairs](../../../.local/recheck/ribbon/comparison.tsv) cover 19 states in both themes. Verified font-first controls, fill, opacity, blend, undo, colour picker on either dock, landscape monitor sizing, direct crop and trim, phone fit and MP4 output. Restored touch tool order after the phone regression; checked English and French.

## Canvas rotation

[Rebuilt server and asset hashes](../../../.local/recheck/spin/provenance.txt) and [32 fresh comparison pairs](../../../.local/recheck/spin/comparison.tsv). Green selection frame and rotation handle use the existing preview and undo pipeline. Reproduced the missing handle; verified 45° pointer preview, Escape, save, undo and keyboard rotation in both themes. Six suites and quick checks passed. The starter still uses two separate title layers, unlike the reference.

## Video timeline

[Build](../../../.local/recheck/contrast/provenance.txt) and [eight pairs](../../../.local/recheck/contrast/comparison.tsv). Shared frame sampling with Trim; bounded decoding to visible cuts. Corrected duration label contrast. Seven suites passed, including distinct frame sampling, missing originals, relink, trim, timeline resize, undo and MP4 inspection. The two-cut fixture lacks the reference audio tracks.

## Desktop toolbars

[Plan](review03-closure-plan.md) · [Measurements](../../../.local/recheck/fold/measurements) · [36 pairs](../../../.local/recheck/fold/comparison.tsv). Restored inline captions and usable collapse (22px poster, 15px video). Eight suites passed after separating desktop, search and phone order expectations. GitHub main unchanged.

## Starter preview

[Status](../../../.local/recheck/status.html) · [Build](../../../.local/recheck/facts/provenance.txt) · [14 pairs](../../../.local/recheck/facts/comparison.tsv). Corrected capture route, metadata, button width and empty grid row. Four suites passed including 180 gallery layouts. Real starter metadata and licence remain visible.

## Open

Resolve toolbar density, panel content, title and audio lanes, waveforms and dialog differences against matching fixtures. No visual sign-off or J01 restart.
