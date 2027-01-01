# Review 03 closure plan

**Goal:** check all 228 approved states in light and dark on a current production build. J01 remains on hold. The integrated ledger identifies scenarios, not visual approvals. [Running checkpoint](review03-visual-recheck.md) · local comparison viewer (`.local/recheck/index.html`, local evidence) · per-theme review queue (`.local/recheck/acceptance.tsv`, local evidence).

## Current checkpoint

As of 12:50 UTC, all 228 pairs have direct specific findings; 114 are accepted within scoped browser review and 114 remain OPEN. The earlier full replay covered 80 named suites across two exact corrective builds and 456 distinct reference-sized PNGs. Later increments include the owner-approved Video/Pack Store annotations, caption/cinema/Projects/translation/voice improvements and the owner text-box fix. Latest exact text-box candidate passed 667 frontend tests and seven targeted real browser suites; see the current evidence ledgers. This does not satisfy full visual or native acceptance. Treat remaining ledger rows as the queue; keep J01 paused.

## Work in order

- [x] Confirm GitHub main, build the server with production assets, verify served bytes, collect the baseline and map both references for every state.
- [ ] **04 + 06 (57 states):** compare the poster and video chrome first. Check toolbar orientation, order, overflow, focus and collapse; structure and inspector content; rulers, preview, timeline tracks, dock/resize and persisted sizes. Reuse the existing editor shell and commands. Exercise both pointer and keyboard with EN/FR and short/wide viewports.
- [ ] Check each editor tool state, picker, dialog, recording, animation, export and recovery path. Compare matched media, duration, layer and track configurations. Separate fixture differences from UI defects. Verify actual saved output, not only previews.
- [ ] **10–12 (22 states):** phone, laptop and French variants. Check touch targets, sheet bounds, menu access, safe area, long labels, keyboard input, focus return and page fit.
- [ ] **01–03 (66 states):** authentication and workspace, navigation, projects, starters, file and recovery dialogs. Use isolated local profiles and test data.
- [ ] **05, 07–09 (83 states):** writing, publishing, media, packs, brand and settings. Test local flows without sending, buying, modifying real accounts or publishing.
- [ ] Rebuild once from the reconciled branch. Recapture every state on this build. Compare against the approved PNGs; rerun affected interaction, accessibility, responsive and export checks. Review cross-screen consistency before sign-off.

## Repeat for each state

1. Open both pairs at reference dimensions. Record the specific differences in the queue, including any wrong scenario or fixture. Check layout, hierarchy, typography, icons, palette, clipping and control positions.
2. Reproduce the defect in the mapped acceptance scenario. Add a failing assertion where measurable. Fix the shared component or feature without rewriting working engines.
3. Rebuild, launch with disposable data and verify asset hashes. Rerun the scenario and adjacent consumers; attach capture paths and test results. Compare both themes again and note unresolved items.
4. Only accept a pair after direct inspection and interaction checks. Invalidate affected decisions when a shared component changes. Run the coverage check and quick checks; commit verified increments. No aggregate score or automated pass closes an unreviewed pair.
