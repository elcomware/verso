# Review 03 — visual recheck (open)

Branch: review03/visual-recheck. Base: GitHub main fd5ddfb31e63eb553a1337a3520e8f50e2f74994. J01 and the story programme remain paused. The historical “verified” rows in [review-03.tsv](review-03.tsv) are not visual sign-off.

## Evidence

Local only, under [.local/recheck](../../../.local/recheck/). Do not ship reference art, test profiles or screenshots.

- [Comparison viewer](../../../.local/recheck/index.html): approved reference beside baseline; select revision where available. [Baseline manifest](../../../.local/recheck/base/provenance.txt) records the revision and served asset hashes. Built the server-tagged executable and production frontend, not the pre-existing development executable.
- [Capture ledger](../../../.local/recheck/base/capture-ledger.tsv): 228 states, 456 distinct reference-sized captures. All 65 mapped interaction suites passed after retries. Rechecked offline suites with isolated main assets and accounts with the main executable. Run `python3 scripts/review03-coverage.py --complete --evidence .local/recheck/base` for integrity only.
- [Paired comparison measurements](../../../.local/recheck/base/comparison.tsv), [group-level triage](../../../.local/recheck/observations.tsv) and [revision retests](../../../.local/recheck/retests.tsv). Differences include fixture content; neither image distance nor a passing test establishes visual acceptance.

## Priority corrections

Poster and Video: desktop rail, header, neutral surfaces, panel widths and handles. Poster: tool order, rulers, page strip, magnification and font chooser. Video: timeline sizing, landscape test with editable title. Preserve saved panel settings. Quick checks passed (638 frontend tests and Go domain checks). Both themes exercised for poster edits and video timing. Checked page fit across 23 viewports per editor, keyboard and pointer docking, guides and native controls with mock host.

The latest [working build](../../../.local/recheck/checked/provenance.txt) served the same index and 157 JS/CSS resources as the production build on disk. All 32 targeted suites passed on this build. The [priority comparison](../../../.local/recheck/checked/comparison.tsv) covers all 57 section 04/06 states in both themes. The revisions also cover 12 related states. Earlier failed attempts are retained in the retest ledger. A 12-track failure exposed overlap under the pinned scene row; corrected the lane sizing and confirmed pointer, reset, keyboard maximum and visibility of all tracks. The font picker now clears the board at the reference viewport.

## Open

Resolve inspector hierarchy, toolbar density, panel content, track layout and dialog differences against matching fixtures. Verify narrow variants and remaining workflows individually; regenerate affected captures and record acceptance per state. No visual sign-off or J01 restart.
