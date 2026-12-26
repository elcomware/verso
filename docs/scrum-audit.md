# Social Studio Scrum audit

**26 December 2026 · 1.0.0-alpha.1 baseline and subsequent work**

**The original plan is unfinished.** At [3ae5347](https://github.com/elcomware/social-studio/tree/3ae5347), 44 stories had partial implementations. The brand inventory was ready for review. No story or sprint had documented team acceptance. The editor can produce real files, but none of the six release targets has passed its full alpha checklist.

| Scope | Sprints | Stories | Points | Backlog | Active | Review | Blocked | Done |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundation audit · EW-001–090 | 18 | 90 | 382 | 45 | 44 | 1 | 0 | 0 |
| Subsequent editor work · EW-091–100 | 2 | 10 | 42 | 1 | 8 | 1 | 0 | 0 |
| Commercial milestone · EW-101–110 | 2 | 10 | 44 | 6 | 3 | 1 | 0 | 0 |
| **Revised plan** | **22** | **110** | **468** | **52** | **55** | **3** | **0** | **0** |

These are two-week sprint estimates. **Active** includes partial work found across the repository. **Review** means evidence is ready for a decision. **Done** requires all stated checks and team confirmation. The completion percentage measures signed-off stories. It cannot estimate how much engineering time remains.

## Evidence and gaps at 3ae5347

| Original sprints | Evidence | What still needs proof |
| --- | --- | --- |
| S01–02 · Foundation | [Go boundary tests](../architecture_test.go), [SQLite lifecycle](../server_test.go), [window simulation](../frontend/tests/window.e2e.mjs) and [brand archive](elcomware_brand_assets.zip) | Interrupt a save, recover the prior revision, test the custom shell on three operating systems, then verify a bilingual save, restart and 1080 × 1350 PNG on each target. |
| S03–06 · Design | [Layout checks](../frontend/tests/layouts.e2e.mjs) cover 6 templates × 7 sizes × 2 languages. [Chromium tests](../frontend/tests/studio.e2e.mjs) exercise two-page PDF and ZIP exports. | Check individual transforms, brand constraints, linked sizes and five-page exports. Review 192 separate background proofs covering 24 variants × 4 ratios × 2 languages. |
| S07–09 · Media and desktop | Page timing, silent browser MP4 output and desktop build paths exist. | Measure encoding and cancellation. Verify clips, audio, timed subtitles, signed installs, rollback and offline recovery on actual hardware. |
| S10–12 · Web and teams | The local Go service stores revisions and rejects stale saves. | Prove workspace isolation, offline replay, conflict recovery, shared review and revision-bound approval on a hosted service. |
| S13–15 · Publishing | [Provider fixtures](../internal/publishing) exercise four immediate single-image sends. The local queue supports scheduled work while its host runs. | Repeat timing, cancellation, no-consent fallback and mixed results per adapter. Test hosted restart. All four live routes remain unverified. |
| S16–18 · Mobile | Responsive views and [native handoff tests](../internal/adapters/native) cover part of the workflow. | Test physical phones, screen readers, offline edits, sharing, signed upgrades and one campaign across all six targets. |

## Editor sprints

Keep original IDs and insert the following work after S02. The [research review](competitive-research.md) compares twelve products and applies Studiora’s editor patterns.

- **S02A · EW-091–095 · 21 points.** Review the research, refine the workspace, persist layers and edit bilingual copy directly on the canvas. Changing a toolbar setting must preserve the selected text.
- **S02B · EW-096–100 · 21 points.** Format just “Lomé” in a headline. Add a photo, line, text and shapes, then select a covered object from the layer list. Review six restrained backgrounds and compare the reopened design with a PNG, PDF and video frame. Repeat with keyboard and touch.

Existing S03 and S04 checks still cover grouping, snapping, brand limits and the complete background library. Local CSV campaigns and recurring slots remain research proposals outside the estimates.

## Commercial milestone

The editor and foundation estimates remain at 20 sprints, 100 stories and 424 points. Two additional sprints cover the [proposed Free and Pro plans](monetization.md). Pro pricing of $9 monthly or $90 yearly awaits approval. Team sales remain outside this milestone.

- **S19 · EW-101–105 · 21 points.** Review the offer and payout route. The [Go billing adapter](../internal/billing) supports activation per installation. The alpha now implements editor limits and server-side automatic posting checks. Mock tests passed. Keep pilot access open until configured. Test sandbox purchases, device transfer, page limits, MP4, expiry and scheduled delivery using simulated social accounts. Preserve existing work after a downgrade.
- **S20 · EW-106–110 · 23 points.** Link a verified purchase to one account, reconcile Freemius events and restore Apple and Google purchases. Check that a creator can move between all six targets without a second charge. Record each store decision separately.

**No paid launch has been approved.** Freemius sandbox checkout, payouts, shared identity and store purchases remain unverified. A local activation cannot establish cross-device access. Keep live payments off during pilot testing.

## How to close the next review

1. Use [backlog.json](backlog.json) for the acceptance criteria, dependency and evidence note on each story. Retest affected original stories on the next build. Preserve the baseline counts above.
2. In the [workbook](Elcomware-Social-Studio-Backlog.xlsx), change **Backlog** statuses as tests pass. Record the build, device, evidence and reviewer in **Alpha** and **Desktop** using the [native test guide](native.md). Record each sprint decision in **Reviews**.
3. Keep [publishing](publishing.md) simulations separate from live access. Only an authorised trial with a matching account, receipt and named reviewer can verify a live route.

## Additional public-edition work for refinement

These items supplement the 110 estimated stories. They have no assigned points or delivery dates yet. The product specification's page 20 records the request. The table below updates the implementation evidence.

| Review item | Evidence in the private alpha | Acceptance still open |
| --- | --- | --- |
| Neutral onboarding | Six editable starters, solid blank canvas and four workspace palettes. A fresh file has no automatic URL, logo or watermark. | Verify keyboard and touch across hosts, including first launch, reset and contrast. |
| Personal defaults | Name, logo, ink, paper, accent and one typeface per default. Overrides on individual layers. SQLite and portable project snapshots. | Confirm account isolation and cross-device defaults. Check brand accessibility with actual creators. |
| Reusable templates | Projects can be copied to independent editable documents. Two earlier branded exports matched the Chromium references. | Verify variants across seven formats and protected layouts. |
| Independent packs | Import, remove, snapshot, export and reimport local collections. Four sample backgrounds verified. | Establish version and update policy, creators’ distribution rights and recovery from failed transfers. |
| Paid packs | Optional operator-defined direct checkout catalogue. Local tests intercept navigation. | Confirm paid delivery and restoration in Freemius sandbox, verify receipts and store rules, then get release approval. |
