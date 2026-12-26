# Social Studio Scrum audit

**26 December 2026 · 1.0.0-alpha.1**

**The original plan is unfinished.** At [3ae5347](https://github.com/elcomware/social-studio/tree/3ae5347), 44 stories had partial implementations. The brand inventory was ready for review. No story or sprint had documented team acceptance. The editor can produce real files, but none of the six release targets has passed its full alpha checklist.

| Scope | Sprints | Stories | Points | Backlog | Active | Review | Blocked | Done |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundation audit · EW-001–090 | 18 | 90 | 382 | 45 | 44 | 1 | 0 | 0 |
| Subsequent editor work · EW-091–100 | 2 | 10 | 42 | 1 | 8 | 1 | 0 | 0 |
| **Revised plan** | **20** | **100** | **424** | **46** | **52** | **2** | **0** | **0** |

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

## Two added sprints

Keep original IDs and insert the following work after S02. The [research review](competitive-research.md) compares twelve products and applies Studiora’s editor patterns.

- **S02A · EW-091–095 · 21 points.** Review the research, refine the workspace, persist layers and edit bilingual copy directly on the canvas. Changing a toolbar setting must preserve the selected text.
- **S02B · EW-096–100 · 21 points.** Format just “Lomé” in a headline. Add a photo, line, text and shapes, then select a covered object from the layer list. Review six restrained backgrounds and compare the reopened design with a PNG, PDF and video frame. Repeat with keyboard and touch.

Existing S03 and S04 checks still cover grouping, snapping, brand limits and the complete background library. Local CSV campaigns and recurring slots remain research proposals outside the estimates.

## How to close the next review

1. Use [backlog.json](backlog.json) for the acceptance criteria, dependency and evidence note on each story. Retest affected original stories on the next build. Preserve the baseline counts above.
2. In the [workbook](Elcomware-Social-Studio-Backlog.xlsx), change **Backlog** statuses as tests pass. Record the build, device, evidence and reviewer in **Alpha** and **Desktop** using the [native test guide](native.md). Record each sprint decision in **Reviews**.
3. Keep [publishing](publishing.md) simulations separate from live access. Only an authorised trial with a matching account, receipt and named reviewer can verify a live route.
