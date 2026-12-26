# Social Studio Scrum audit

**26 December 2026 · 1.0.0-alpha.3 in development**

**The original plan is unfinished.** At [3ae5347](https://github.com/elcomware/social-studio/tree/3ae5347), 44 stories had partial implementations. The brand inventory was ready for review. No story or sprint had documented team acceptance. The editor can produce real files, but none of the six release targets has passed its full alpha checklist.

| Scope | Sprints | Stories | Points | Backlog | Active | Review | Blocked | Done |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundation audit · EW-001–090 | 18 | 90 | 382 | 45 | 44 | 1 | 0 | 0 |
| Subsequent editor work · EW-091–100 | 2 | 10 | 42 | 1 | 8 | 1 | 0 | 0 |
| Commercial milestone · EW-101–110 | 2 | 10 | 44 | 5 | 4 | 1 | 0 | 0 |
| Public edition · EW-111–135 | 5 | 25 | 107 | 11 | 14 | 0 | 0 | 0 |
| **Revised plan** | **27** | **135** | **575** | **62** | **70** | **3** | **0** | **0** |

The previous 22 sprints retain their 110 stories and 468 points. Before this revision, 52 were in backlog, 55 active and three in review. EW-106 moved to Active for shared account work. S21–25 add 107 points. At two weeks each the full plan spans 54 forecast weeks. Reforecast from accepted work.

**Active** includes partial work found across the repository. **Review** means evidence is ready for a decision. **Done** requires all stated checks and team confirmation. The completion percentage measures signed-off stories. It cannot estimate how much engineering time remains.

## Private build 15

[Workflow 51888598048](https://github.com/elcomware/social-studio/actions/runs/51888598048) passed the source and server checks plus all five native packaging jobs. The Linux window saved a project through Wails. Android used test signing and the iOS bundle targets a simulator. The local browser build isolated a guest and two signed-in profiles through logout and return. Neither live commerce nor physical-device acceptance was exercised.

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
- **S20 · EW-106–110 · 23 points.** EW-106 now covers email-code sign-in through the shared Go service. Link one verified Freemius purchase to one creator. Reject duplicate claims, expired codes and reused codes. Test restored Pro access on Linux, Windows, macOS, web, Android and iOS without a second charge. Switch users and sign out. Check offline recovery, renewal, cancellation through the paid term and refunds. Test Apple and Google restores separately. Record each store decision. Keep project sync opt-in.

**No paid launch has been approved.** Freemius sandbox checkout, payouts, cross-device access on all six targets and store purchases remain unverified. A local activation cannot establish cross-device access. Keep live payments off during pilot testing.

## How to close the next review

1. Use [backlog.json](backlog.json) for the acceptance criteria, dependency and evidence note on each story. Retest affected original stories on the next build. Preserve the baseline counts above.
2. In the [workbook](Elcomware-Social-Studio-Backlog.xlsx), change **Backlog** statuses as tests pass. Record the build, device, evidence and reviewer in **Alpha** and **Desktop** using the [native test guide](native.md). Record each sprint decision in **Reviews**.
3. Keep [publishing](publishing.md) simulations separate from live access. Only an authorised trial with a matching account, receipt and named reviewer can verify a live route.

## Public edition delivery

[Specification page 20](Elcomware-Social-Studio-Specification.pdf#page=20) and the workbook now include all five sprints. The new stories build on S02A–B for direct editing and S20 for account access. The two Studiora references informed preview and selection behaviour. Social Studio centres on a post. A creator picks a starter, edits a copy, previews the result and exports or schedules it. Keep settings outside that path.

| Sprint | Current evidence | Acceptance still open |
| --- | --- | --- |
| S21 · EW-111–115 · 21 points | Project desk, template filters, recent drafts, live previews and contextual editor tested locally. A rejected save kept the draft open. | Preview one post at the correct ratio. Open a matching editable copy or blank canvas. Keep file actions in the header, selection tools beside the work and detailed properties in one inspector. Remove repeated or inactive controls. Test keyboard, touch, save failure and safe return. |
| S22 · EW-116–120 · 21 points | Neutral defaults plus four optional appearances. Independent heading and body fonts, light and dark previews, portable kit import and kit persistence tested. An optional Social Studio logo kit applied only on request. | Export as a guest without imposed colours, watermark, logo or link. Start with neutral controls. Set the studio logo and wordmark. Save a personal name, logo, ink, paper, accent and heading and body fonts. Preview light and dark palettes. Confirm reset, contrast and identical exports after a workspace switch. Check account isolation and opt-in transfer. Reapply a kit to older projects only by request. |
| S23 · EW-121–125 · 21 points | Eight editable starters use generated imagery. Tested image replacement, focal position, zoom and 112 photo size and language combinations. All 16 English and French portrait PNGs matched the artwork canvas byte for byte. | Verify source and distribution rights. Review six distinct compositions with real subjects and credible English and French copy, captions and alt text. Replace a photo and adjust focus, crop and contrast. Compare 84 proofs across seven sizes and both languages, separate from S04. Test an image, carousel and motion frame on a phone. |
| S24 · EW-126–130 · 21 points | Projects can be copied. Four sample backgrounds, local pack imports, removals, snapshots and transfers have been exercised. See the [library guide](kits.md). | Protect the reusable master when changing a copy or a size variant. Keep packs independent of brand kits. Verify versioned updates, redistribution permissions, offline reopening and recovery after damaged or interrupted transfers. |
| S25 · EW-131–135 · 23 points | An optional operator catalogue exists. Local tests intercept checkout navigation. | Keep built-ins free. Show pack contents, terms and price. Verify a separate account receipt per pack, deliver it and restore on a second device. Retain purchases after Pro ends. Refund only the affected pack. Preserve drafts. Record separate store and direct sales decisions. |

**Next review.** Repeat the photo starter and blank-canvas journeys under two accounts and as a guest on physical devices. Demonstrate verified Pro restoration on independent clients before closing S20. Only approve pack distribution after checking rights and paid delivery. None of these estimates authorises a live charge or publication.
