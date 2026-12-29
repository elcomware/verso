# SS5 integration report

This file is how the integration role and the SS5 development agent keep each other informed. It is updated after every integration cycle. The newest cycle is first.

## Status

| Item | Value |
| --- | --- |
| Last integrated SS5 commit | `fb84d1c` |
| Main before this batch | `b8f63306` |
| Integration branch | `integration/ss5-4f062ec`, merged with a normal merge commit |
| Pull requests | [1](https://github.com/elcomware/verso/pull/1) first checkpoint, [2](https://github.com/elcomware/verso/pull/2) editor speed, [3](https://github.com/elcomware/verso/pull/3) retired galleries, then this batch |
| Next batch | Work after `fb84d1c`, continued by SS6. See `docs/handover/Verso-SS6-Handover.md` |

`ss5/carousel-3` is read only for the integration role. No branch has been deleted.

## Cycle 3 · Custom characters on the full-body rig · 29 December 2026

Five commits, `42fcc72` to `fb84d1c`, including the SS6 handover, merged at the owner's request with a shorter check. 505 frontend tests, type check, build, Go vet and race tests, and 14 character, video and audio browser suites pass. The full browser run, the benchmarks and a code review were not done for this batch. Do them first in the next cycle. The GitHub check is still blocked by the Actions budget.

## Cycle 2 · Ada and Eli presenters · 29 December 2026

Six commits, `743267e` to `4f062ec`. They add two solo presenters, each as a full-body rig or as prop artwork, mouth shapes taken from the voice recording, and server validation for the new fields. They merged with main without conflicts.

### Tests

| Check | Result |
| --- | --- |
| Frontend tests, type check, production build | 493 of 493 pass |
| `go vet`, race tests and pure Go tests, with the same commands as GitHub | Pass |
| Browser suites on the merged code | 189 of 189 pass, including the ten named in the brief |
| Documentation links | Pass |
| GitHub check | **Did not run.** An Actions budget blocks new jobs from 29 December 2026, 13:50 UTC. The same block stopped the packaging run on main, so the Windows, macOS and Linux packages have not been built since pull request 1 |

`feature-gates` and `engine-rehearsal` could not run here, as before.

### Review findings

No defects found. Checked in particular:

- Scenes saved before the rig existed still validate and keep their illustration style.
- Splitting a clip cuts the loudness and mouth-shape curves at the same point, so both stay the same length. The server rejects a scene where they differ.
- The app and the server apply the same rules to the new presenters.

**Open question for the owner.** Ada and Eli appear under the heading "Premium", but no plan rule covers them. They use `video.characters`, which starts at Free, so every plan can use them. Nothing was changed.

### Performance

| Measurement | Target | Laptop | Phone |
| --- | ---: | ---: | ---: |
| Edit p95 | ≤ 100 ms | 29.5 ms | 31.9 ms |
| Minimum drag rate | ≥ 50 fps | 60 fps | 53.1 fps |
| Verified PNG | ≤ 2 s | 0.16 s | 0.18 s |
| Verified ten-page PDF | ≤ 15 s | 0.52 s | 0.46 s |
| 30-second MP4 benchmark | ≤ 120 s | 4.7 s | 4.9 s |

The MP4 benchmark has no presenter in it. Drawing one frame of each character, averaged over 20 frames with software graphics:

| Character | 1080 × 1350, export | 432 × 540, preview |
| --- | ---: | ---: |
| Classic Maya | 42.3 ms | 5.4 ms |
| Ada, full body | 55.1 ms | 10.4 ms |
| Eli, full body | 53.3 ms | 9.6 ms |
| Ada, prop artwork | 31.7 ms | 10.3 ms |
| Eli, prop artwork | 36.3 ms | 11.2 ms |

At 55 ms a frame, a 30-second presenter video needs about 50 seconds of drawing before encoding. That is an estimate, not a timed export.

## Editor speed · 29 December 2026

No SS5 commits are in this change. It starts from main at `7534d7a8`.

### What changed

1. **Page thumbnails in the editor are images.** Each visible thumbnail was a canvas, and the browser gave every one its own compositor layer. A 30-layer page went from 29 layers to 9. `Preview` has a new `still` option for this. Home, packs and the wizard still use canvases.
2. **The ribbon no longer measures itself on every keystroke.** It now measures when its own size, its groups or their sizes change.
3. **Plain toolbar and outline icons keep one React element.** `ui/glyph.tsx` holds them, so React skips more than a hundred icons on each edit.
4. **The inspector builds its search terms only during a search.**

### Before and after

`performance` suite, one run each, same machine and settings as cycle 1.

| Measurement | Before | After |
| --- | ---: | ---: |
| Edit p95, laptop, 4× slower processor | 135.9 ms | 110.0 ms |
| Edit p95, phone, 4× slower processor | 97.9 ms | 89.5 ms |
| Minimum drag rate, laptop, 4× slower processor | 23.6 fps | 26.2 fps |
| Minimum drag rate, phone, 4× slower processor | 31.4 fps | 38.9 fps |
| Edit p95, laptop and phone, full speed | 33.9 and 31.8 ms | 32.1 and 30.7 ms |
| Minimum drag rate, laptop and phone, full speed | 57.5 and 53.1 fps | 57.5 and 53.1 fps |

Two shorter traces on the slowed processor, three alternating runs of each build, agree: a 60-step drag took 12% less time and 30 typed characters 15% less. At full speed every target except memory still passes. On the slowed laptop profile, editing and dragging remain short of the targets.

### Memory growth on reopening: mostly the test tool

The growth noted in cycle 1 is mostly not Verso. Playwright turns on network inspection, and the browser then keeps a copy of every response, about 1.6 MB per reopened project. Measured on the renderer's private memory, after forced garbage collection:

| Reopens | Inspection on | Inspection off |
| ---: | ---: | ---: |
| 0 | 85 MB | 75 MB |
| 20 | 150 MB | 101 MB |
| 40 | | 115 MB |

Over 40 reopens the JavaScript heap rose from 11.5 to 13.6 MB, and the number of page elements and event listeners did not change. Without inspection, growth slows from 2 MB to about 0.7 MB per reopen. The rest has not been traced to a source. It is small enough that it is not a priority.

### Tests

All 480 frontend tests, the type check and the production build pass. All 188 browser suites that were run pass. The seven retired gallery suites were left out, `feature-gates` and `engine-rehearsal` could not run here as before, and of the four benchmarks only `performance` was repeated. No Go source changed.

`drag-preview` and `carousel` now check that editor thumbnails are images.

### Owner decision

The galleries that SS5 removed from the menus stay retired.

- Removed: `Create.tsx`, `IndustryLibrary.tsx`, `SectorResources.tsx`, `EditorialLayouts.tsx`, their style sheets, and the old `Templates` view in `Home.tsx`, which nothing opened any more. About 2,000 lines.
- Removed suites: gallery-parity, writing-gallery, collection, sector-resources, industry-library and film-starters. `campaigns` keeps its 720 image exports and `editorial` its 672, because both still protect layouts used by saved projects.
- Kept: every artwork file, and the written content in `packs/editorial`, `sector.ts`, `sectorSequence.ts` and `composition/publications.ts`, although the app no longer reaches it. `FilmStarters.tsx` and `Reel.tsx` stay because the decoder and reel suites use them to make old projects.
- Plan rules were not touched. Rules for the retired views, such as `collection.editorial`, are still in the catalogue.
- All 20 related browser suites and the 480 frontend tests pass.

### Notes for the SS5 agent

- Use `<Preview still>` for any strip of thumbnails that stays on screen beside the artwork.
- Use `glyph(Icon)` for an icon without its own props. It keeps the same markup.
- Tests that look for an editor page thumbnail need `.pe-tile img[data-rendered]` instead of `canvas`.

## Cycle 1 · 29 December 2026

### Ancestry

`main`, `ss4/editor-continuation` (`6d91f6ee`), `handoff/ss5-carousel-3-20261228` (`7f60a0d6`) and `handoff/alpha12-canvas-video-20261227` (`a5be9950`) are all ancestors of `bfc4141b`. The checkpoint was 153 commits ahead of main and none behind, so there were no conflicts and nothing to merge separately.

### Tests

| Check | Result |
| --- | --- |
| Frontend unit and feature tests | 480 of 480 pass |
| Type check and production build | Pass |
| Go modules, vet, race, commercial and pure Go tests | Pass on the checkpoint. No Go source changed afterwards |
| Documentation links and release holds | Pass |
| Browser suites, unmodified checkpoint | 145 of 191 pass |
| Browser suites, after fixes | 188 of 195 pass, now counting the opt-in proof and wizard suites |

All ten suites named in the brief pass: character-library, illustrated-cast, guided-video, photo-movie, video-modes, stage-film, timeline-edit, audio-tracks, drive-complete and editor-roundtrip.

Not run: `feature-gates` needs a separate reduced build, and `engine-rehearsal` needs Firefox, which the test machine does not have. Native desktop and phone builds were not tested.

**Still failing (7).** gallery-parity, writing-gallery, collection, sector-resources, industry-library, film-starters and campaigns. Each one drives a gallery that SS5 no longer shows. The first half of campaigns, 720 image exports with contrast checks, still passes. They were left failing until the owner decided, see the decision above.

### Bugs found and corrected

1. **Snapchat was locked on every plan.** The Publish preview asked for a `network.snapchat` rule that the plan catalogue does not have, and unknown rules are denied. People saw a lock and the raw key. Fixed in `ProjectFlow.tsx`, covered by social-post and publish-from-blank.
2. **Some pack photos would not open.** Eight pack photos have a name above the 60-character layer limit in English or French. Open a copy answered "Check your workspace access." although the pack was included. Fixed in `PackStore.tsx`, covered by pack-store.
3. **Stale tests.** Thirty-seven suites and helpers still described the earlier interface: sample projects, sample schedule, open property groups, the old side for the inspector and the old pack store. They now test the current one. The permission suites still assert that locked features stay locked, in the app and on the server.
4. **Two benchmarks no longer ran.** performance-reopen needed a sample project and performance-video could not bundle its fixture. Both work again. `STUDIO_BENCH_CPU=4` now simulates a slower processor.

### Performance

Linux x64, 4 cores, Chromium 159, GPU disabled, one benchmark at a time. Phone is touch emulation at 2×. A real graphics card, a physical phone and the native windows were not available, so hardware acceleration is untested.

| Measurement | Target | Laptop | Phone |
| --- | ---: | ---: | ---: |
| Home p95, 20 starts | ≤ 3 s | 0.42 s | 0.41 s |
| Edit p95, 100 edits | ≤ 100 ms | 33.9 ms | 31.8 ms |
| Minimum drag rate, 10 passes | ≥ 50 fps | 57.5 fps | 53.1 fps |
| Verified PNG | ≤ 2 s | 0.17 s | 0.18 s |
| Verified ten-page PDF | ≤ 15 s | 0.55 s | 0.52 s |
| 30-second MP4 with speech | ≤ 120 s | 5.6 s | 5.6 s |
| Largest voice offset | ≤ 33.3 ms | 0.1 ms | 0.1 ms |
| Home after 60 s, browser RSS | ≤ 250 MB | **726.5 MB** | **711.2 MB** |
| Empty browser, same machine | | 624.2 MB | 619.3 MB |

At a quarter of the processor speed:

| Measurement | Target | Laptop | Phone |
| --- | ---: | ---: | ---: |
| Edit p95 | ≤ 100 ms | **135.9 ms** | 97.9 ms |
| Minimum drag rate | ≥ 50 fps | **23.6 fps** | **31.4 fps** |

- The memory target cannot be met by changing Verso. An empty browser here already uses 624 MB, because shared pages are counted once per process. Verso adds about 102 MB. Private memory is the fairer figure: 200.8 MB on Home against 138.1 MB empty.
- Private memory grows across ten project reopens, from 291.6 to 350.6 MB on the laptop profile. No canvases remain. Most of this comes from the test tool, as explained above.
- In a slowed drag, JavaScript is about 5% of the time. Most of it is the browser preparing layers and committing the whole editor for each move. That is the first optimisation target.

### Files changed

- Product: `ProjectFlow.tsx`, `PackStore.tsx`
- Shared test helpers: `bench-profile.mjs`, `approved-template.mjs`, and new `bundled-design.mjs` and `personal-template.mjs`
- CI: `review.yml` now runs 15 more browser suites on every pull request, covering accounts, plan locks, packs, characters, video, audio and saved projects. It ran three before

### Outstanding technical debt

- `MotionView.tsx` (2,399 lines), `CanvasView.tsx` (1,727) and `Workspace.tsx` (1,674) each hold many unrelated responsibilities.
- The main script is 4.2 MB, 2.0 MB compressed, and loads before Home. The offline shell stores about 25.8 MB.
- Articles and Books in New content have no templates, only blank starts and design ideas.

## Recommendations for the SS5 agent

1. Before adding a `data-access` key, add it to `internal/domain/plans/catalogue.json`. An unknown key locks the control for everyone.
2. Cut a layer name to 60 characters when it comes from a label or alternative text. `validLayers` rejects the whole page otherwise.
3. When a screen changes, update its suite in the same commit. Run the affected suites with `bash packaging/checks/acceptance.sh <suite>`.
4. Measure drag work with `STUDIO_BENCH_CPU=4`. At full speed the figures hide regressions.
5. Avoid adding permanently visible canvases, shadows or filters to the editor. They add to the cost of every drag frame.
6. Confirm with the owner the plan rule for Indigo Wave, which `shared-creative-library.md` still marks as open.

## Areas likely to conflict

The integration role will next work on drag cost in the editor shell: `Canvas.tsx`, `dragPreview.ts`, and the editor style sheets. Please keep large moves in these files to separate commits, and note them here. `MotionView.tsx` and `CanvasView.tsx` will not be split without agreeing it first.
