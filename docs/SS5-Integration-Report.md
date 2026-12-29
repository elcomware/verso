# SS5 integration report

This file is how the integration role and the SS5 development agent keep each other informed. It is updated after every integration cycle. The newest cycle is first.

## Status

| Item | Value |
| --- | --- |
| Last integrated SS5 commit | `bfc4141b` |
| Main before this cycle | `f9d1c438` |
| Integration branch | `integration/ss5-bfc4141b` |
| Pull request | [1](https://github.com/elcomware/verso/pull/1), merged with a normal merge commit. Run `git log -1 --merges origin/main` for the resulting main commit |
| Next batch | `ss5/carousel-3` after `bfc4141b`. Three commits were waiting on 29 December 2026: `743267e`, `d50f789`, `49f2f9e` |

`ss5/carousel-3` is read only for the integration role. No branch has been deleted.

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

**Still failing (7).** gallery-parity, writing-gallery, collection, sector-resources, industry-library, film-starters and campaigns. Each one drives a gallery that SS5 no longer shows. The first half of campaigns, 720 image exports with contrast checks, still passes. They were left failing on purpose, see the open decision below.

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
- Private memory grows across ten project reopens, from 291.6 to 350.6 MB on the laptop profile, and most of the growth is in the first five. No canvases remain. Whether this is a leak or memory the browser has not yet reclaimed is still to be checked.
- In a slowed drag, JavaScript is about 5% of the time. Most of it is the browser preparing layers and committing the whole editor for each move. That is the first optimisation target.

### Files changed

- Product: `ProjectFlow.tsx`, `PackStore.tsx`
- Shared test helpers: `bench-profile.mjs`, `approved-template.mjs`, and new `bundled-design.mjs` and `personal-template.mjs`
- CI: `review.yml` now runs 15 more browser suites on every pull request, covering accounts, plan locks, packs, characters, video, audio and saved projects. It ran three before

### Outstanding technical debt

- `MotionView.tsx` (2,399 lines), `CanvasView.tsx` (1,727) and `Workspace.tsx` (1,674) each hold many unrelated responsibilities.
- The main script is 4.2 MB, 2.0 MB compressed, and loads before Home. The offline shell stores about 25.8 MB.
- Not reachable from the app: `FilmStarters.tsx`, `FilmStartersData.ts`, `Create.tsx`, `Reel.tsx` and `composition/publications.ts`. `IndustryLibrary`, `SectorResources` and `EditorialLayouts` are still bundled but no longer shown.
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

## Open decision for the owner

SS5 removed several galleries from the interface on purpose, following `shared-creative-library.md`: the 22 sample designs, 24 editorial layouts, article and book templates, film starters, and the pack Resources, Campaign series and Industries views. Their source files and assets are all still in the repository. If the removal is final, the unused code and its seven suites can be retired. If not, the galleries can be reconnected.
