# Verso · SS6 to SS7

29 December 2026 · Elcomware · Private engineering and creative handover

**Start here.** Verso is the desktop-first creation and publishing product previously called Social Studio. The Library folder still uses that name. The owner expects to move soon from video and 3D into packs, posters and the other creative tools. Preserve the character work. Its visual quality is still under review. Read the owner's newest message before choosing the next deliverable. If the owner simply says to continue, inspect the shared poster gap in section 4 first. A proposed design or feature below is not a recorded approval.

## 1. Recover the current source

Private repository [elcomware/verso](https://github.com/elcomware/verso). Source branch [ss6/character-performance](https://github.com/elcomware/verso/tree/ss6/character-performance). Read this file at the fetched tip. The final documentation commit follows the packaging checkpoint below. Do not pin the checkout to the older build.

| Reference | Meaning |
| --- | --- |
| 42b0b2d08608d94fca969c68c8cf4f1d0ae1e596 | main at handover. SS5 through fb84d1ce was already integrated via PR 6. The previous three-commit warning is resolved. |
| 24859283 | Short speech closures, eyelids and cheeks |
| 59490671 | Heel and toe roll, supporting hip, fabric and locked wide framing |
| 93babae5 | Eye lead, pointing, notebook grip and reading |
| ae0e47ba4679a216e95a2c68335ab4faf6667cce | Tested application and Linux source. Z-axis walking and camera correction. Tree b0fa3003743e7dac3812f68b9afad6798712d548. |
| a5cb1b13461701e2c66a18af491965e7ad84b2d0 | Linux reproduction tools and corrected private asset inventory |
| Branch tip | Includes both SS7 documents. At publication six SS6 commits await the integration agent. Recheck before acting. |

For a fresh Git checkout with authorised GitHub access, run this in a new directory. For an existing checkout inspect status, remotes and worktrees first. Preserve other agents' changes.

```bash
git clone --no-single-branch https://github.com/elcomware/verso.git verso-ss7
cd verso-ss7
git fetch origin --prune
git status --short --branch
git branch --remotes
git log --oneline --decorate -10 --all
src=origin/ss6/character-performance
git rev-parse "$src" origin/main
git log --left-right --oneline "origin/main...$src"
git merge-base --is-ancestor ae0e47ba4679a216e95a2c68335ab4faf6667cce "$src"
git merge-base --is-ancestor a5cb1b13461701e2c66a18af491965e7ad84b2d0 "$src"
git show "${src}:docs/handover/Verso-SS7-Handover.md"
```

- If SS6 remains ahead, branch from the fetched SS6 tip. For example, after confirming the new branch name is unused, run `git switch -c ss7/creative-library "$src"`. If that branch already exists, inspect and resume its latest work. Use a separate worktree if another agent is working locally.
- If merged or the remote branch was removed, check the history of main, the integration PR and the files. With a squash, compare the equivalent changes, including body-depth, the EN/FR actions, schema, owner tools and handover. Start from current main if it contains the work. If histories diverge, retain both and coordinate integration. Never reset, restore an old recovery ZIP, force-push or merge into main. A separate integration agent handles main.
- If Git transport is unavailable, use the connected GitHub app. Read live refs and recursive tree, check truncation, retrieve source and binary blobs at that SHA and verify paths, modes and Git blob hashes. Preserve the lockfile, public assets, fonts and the full narrator.mp3. A partial scratch Git index is unreliable. Base any new remote tree on the verified full parent tree and update the development ref only if the parent still matches. SS6 verified 1,791 files at the application checkpoint.
- Commit tested increments in small batches. Before and after a normal `git push -u origin HEAD`, check branch, diff, status, remote SHA and the compare view. Keep private voices, owner images, review archives, browser profiles, generated builds and account material out of Git.

## 2. Run the product

Use Node 22 with npm, Go 1.26, Git, Chromium and FFmpeg/ffprobe. SS6 used Node 22.24.0, Go 1.26.12, React 19, TypeScript, Vite, Wails v3.2.0 and SQLite. Run from repository root. The editor is embedded into both hosts, so rebuild the frontend before the hosts.

```bash
go mod download
go mod verify
(cd frontend && npm ci && npm test && npm run build)
go test ./internal/domain/project
go test -tags server ./...
node frontend/tooling/assetReview.mjs --check
bash packaging/build/server.sh
bash packaging/build/native.sh linux
# Either export STUDIO_BROWSER with an installed Chromium path or install it here.
(cd frontend && npx playwright install chromium)
bash packaging/checks/acceptance.sh character-library
# Manual local session with disposable project data
bin/verso-server -port 7816 -data "$(mktemp -d)"
```

Open http://127.0.0.1:7816/#home with a fresh browser profile. A separate browser profile isolates IndexedDB media. Stop the host before reusing its port. For focused work run the relevant suites in sections 3 and 4. CI and a release decision are separate.

**Private Linux test.** In Social Studio get Verso-SS6-Linux-x64.zip and the editable project separately. Extract, open the Verso directory and run `./start-test` or `./start-test --web`. The graphical app needs GTK 4 and WebKitGTK 6.0. The launchers use separate profiles under ~/Verso-SS6-test. Read START-HERE.txt in English or French. SHA-256 of the delivered archive is `0835444514a61ca4410fcc88fe439ec3cb41a153c5bce38dec8862ebadba5d30`.

To recreate that specific test from a full Git history, use the updated wrapper from the SS6 tip, with a populated npm cache for its offline install, Go dependencies and Chromium available. Supply a new absolute output folder outside the checkout.

```bash
bash packaging/owner-linux/build.sh ae0e47ba4679a216e95a2c68335ab4faf6667cce "$HOME/verso-ss6-rebuild"
```

The wrapper pins the source tree. Do not relabel a newer build. The packer reproduced the original ZIP byte for byte from the tested binaries, checked 279 embedded assets in each binary, licences, archive and extracted checksums. The full Git archive wrapper was syntax-checked. The hosted workspace used a verified source snapshot for the builds. Native GUI launch and real phone and owner laptop results remain open.

## 3. Keep the character work reproducible

In the **Social Studio** Library, import **Verso-SS6-Character-Studio.ewstudio** through My projects → Import project. It carries nine editable scenes, 55 seconds, 1,650 frames at 1080p30 and four original voice tracks starting at 0, 9, 18 and 27 seconds. The earlier Verso-Character-Workshop.ewstudio is a four-scene baseline. Do not overwrite either.

| Time | Actual Verso export | What to inspect |
| --- | --- | --- |
| 0–18 s | Verso-SS6-Ada-Eli.mp4 | Ada in Illustrated 2D and Eli in Cinematic 3D. Wide walks, pivots, weight and stopping. |
| 18–36 s | Verso-SS6-Tari.mp4 | Same custom presenter in both finishes. Speech close-up and point at a nine-layer editable planet. |
| 36–44 s | Verso-SS6-Notebook.mp4 | Eli and Tari holding and reading a notebook. Silent. |
| 44–55 s | Verso-SS6-Depth-Walk.mp4 | Scene 9. Eli approaches 2.31 m, turns, walks back and settles. One locked camera. Silent. |

The first two exports have Opus audio. All four are H.264 exports from the editor engine. The earlier Ada and Eli Studio MP4s, supplied turnarounds and portraits remain visual benchmarks. Never paste their frames into a performance. Custom characters must get the same movement.

- The old walk covered roughly 1.69 m sideways and 0.37 m in depth. Following the pelvis masked much of the depth. Keep this existing action. Scene 9 uses 3D stage → Action · Eli → Walk towards camera and back. The new approach, depart and roundTrip actions choose Wide and Still. Allow 3.5 seconds one way or at least 8.5 seconds for the return. Preserve cut timing and planted shoes. The perspective change comes from world coordinates.
- Under frontend/src/features/video, native/pose.ts owns the shared timed rig and foot marks, sole.ts the shoe contact surface, framing.ts and render.ts the camera, floor, shadows and rooms. See grip.ts, limbs.ts, clothes.ts, face.ts, speech.ts and expression.ts. Both finishes use one pose. Classic retains earlier actions and pair behaviour. Keep stage3d/StageControls.tsx, characterDirection.ts, validateStage.ts and internal/domain/project/stage.go in sync.
- Speech is acoustic estimation. Acting, hands, fabric, face fidelity and expression still need visual approval. Notebook contact is a specific grip. General prop manipulation, page turns and unrestricted drawn XYZ paths remain proposals. The next possible movement test is a user-defined curved path with fixed feet, camera and timing across a cut. Avoid expanding the cast before quality review. If the owner switches tasks, leave these items parked.
- SS6 passed 519 frontend tests, the Go project and server suites, production builds, character-library browser acceptance and legacy-marks. The packaged loopback editor imported all nine scenes offline in fresh 1440 px and 390 px profiles. Desktop re-export preserved all four voices byte for byte and their track settings. The 270 sampled Tari poses matched across finishes. Earlier SS6 checks covered timeline-edit, video-modes, portable, audio-tracks, stage-film, drive-complete and h264-export. These used isolated test data. The previous missing starter narration was recovered and decoded successfully.
- Verify CPU fallback and actual frame times on the owner's Linux Mint i5-7300U, Intel HD 620, 16 GB and on a budget phone when available. The hosted export used software rendering. No claim of real-device performance, exact lip reading, full CI, paid transactions or live Drive synchronisation.

## 4. Transition to packs, posters and the creative library

**The first gap found by reading the code.** New content → Posters → Blank poster already creates a single page for Design. Design ideas offers generated work when enabled. In the separate Visuals gallery, creative/templateLibrary.ts recognises the poster kind but registers no authored poster key. Meanwhile catalog/PageLayouts.tsx returns six existing projects/model.ts layouts early for posters and bypasses the shared registry. Reproduce this in the browser before editing. No poster was authored in SS6.

**Suggested first deliverable if the owner moves to posters.** Choose an actual owner brief or reference if supplied. Otherwise, a useful first proof is a bilingual event poster with a strong editorial headline, date, venue, replaceable portrait and clear invitation. Test at 1080 × 1350. Reuse its visual parts in a genuinely different design, such as a speaker announcement with a new hierarchy. This is a starting proposal. The owner values distinctive, mature, globally relevant work that justifies a paid subscription. Inspect actual output before increasing volume.

1. Read docs/shared-creative-library.md, docs/design-generator.md, docs/verso-blank-workflow.md, docs/pack-review.md and docs/asset-review.md. Confirm the current implementation in the browser. Use a fresh guest profile, try both languages and save a baseline still. Check the Library for the relevant source brief. Do not turn demo names into the owner's permanent brand.
2. From frontend/src/features, trace workspace/Workspace.tsx → creation/blankContent.ts → canvas/CanvasView.tsx and Canvas.tsx. For authored templates inspect creative/CreativeGallery.tsx, templateLibrary.ts, catalogue.ts, parts.ts, photos.ts, access.ts, LibraryPicker.tsx and catalog/PageLayouts.tsx. Extend the typed Key and template factory as well as the listing. Preserve existing poster choices, IDs, saved documents, preview behaviour and blank starts.
3. Use native editable text, paths, shapes, gradients, masks, replaceable photos, groups and brand controls. Compose the poster once and use the same recipe in both entry points. Give every instance independent IDs. A pack groups references to shared parts. Reuse colours, motifs, illustrations, fonts and spacing rules through the visual dictionary. Avoid flattened screenshots, repeated stock faces and a catalogue of simple recolours. Keep licences, provenance and private assets separate.
4. The active ideas path starts at composition/Ideas.tsx → libraryIdeas.ts with creative/ideaTopics.ts. Inspect the actual dispatch before changing older composition/posters.ts, portraitPoster.ts, recipe.ts, quality.ts or packs/posts. A generator should enforce constraints, handle long English and French text, check contrast and spacing, vary compositions and reject bad results. First prove the authored design and reuse.
5. Current layer validation permits 64 layers per page and vector IDs through 244. Verify layers/layers.ts and internal/domain/project/layer.go together. Never renumber saved identifiers. Keep plan checks at preview, copy, insertion and export according to policy. Confirm access again after asynchronous loads. Keep pack rules and layer rules consistent.
6. As a beginner open the preview, open a copy, edit actual text, replace and crop the image, change the brand, duplicate and undo. Reopen in a fresh profile from a portable backup. Prove the master and second copy are independent. Check the in-editor layout picker and existing poster imports. Inspect actual exported PNG pixels at full size and phone size for overflow, alignment, contrast, cropping and spacing. Check desktop and touch, light and dark, English and French, locked and allowed paths. Deliver editable projects and actual stills. Use PDF for a multi-page review when useful.

After building, select relevant suites and add a regression for the new workflow. These are SS7 checks to run, not SS6 poster results.

```bash
bash packaging/checks/acceptance.sh creative-library page-layouts design-ideas poster-art
bash packaging/checks/acceptance.sh canvas responsive portable element-replacements
bash packaging/checks/acceptance.sh pack-store pack-proofs template-colours gallery-filters
```

**Carousel backlog.** Indigo Wave is Carousel 03, already built. See creative/collections.ts and docs/shared-creative-library.md for native recipes, paired photo trims, editable wave, swell, orbit and soundwave. The private branch uses the Violet Grid rule pending a product decision. Further reference families include purple and lime numbered editorial cards, white and lavender curves, green graph paper and tickets, lime circular photo frames and navy flowing gradients. Do not rebuild Carousel 03 or assume the order is fixed. Apply any new owner priorities.

## 5. The rest of Verso

Use docs/architecture.md, docs/open-work.md and docs/launch-review.md as maps. Check implementation and evidence against the current branch. An older checklist alone does not establish completion.

| Work area | Where to resume and what to preserve |
| --- | --- |
| Write | articles, spelling, wizard, composition/publications and docs/writing-reference.md. EN/FR, article blocks, books, covers, outline and caption flows. Local suggestions should work offline. |
| Design | canvas, layers, creative, brand, rendering, typography, backgrounds and export. Posters, carousels, diagrams, infographics, templates and brand kits share the editable document model. |
| Video | video/StudioModes.tsx, MotionView.tsx, clipEdits.ts, animation/timing.ts, video/audioMix.ts, motionAudio.ts and encode.ts. Edit, Doodle, 2D animation and 3D studio share a timeline. Keep trimming, split/undo, voice rematching, captions, overlays and twelve independent audio slots, four per type. |
| Publish | planner, publishing, review, teams and docs/publishing-readiness.md. Preserve approval, receipts, recovery and scheduling. No permission to post live or change external accounts. |
| Storage and services | projects/portable.ts, drive, google, media and docs/workspace-storage.md. Preserve local guest and SQLite, optional sign-in and Google Drive. Test media and track settings without relinking. Keep provider credentials outside source and client assets. |
| Commercial access | features.json, frontend/src/features/plans, Go plan policy and docs/plan-configuration.md. Preserve Free, Mini, Max and Ultimate. Only administrators configure assignments. Show what unlocks a restricted action. No live Freemius changes, purchases or deployment. |

Keep the shared shell consistent. Pages and Layers on the left by default, Inspector on the right, resizable and independently foldable groups, touch drawers, visible labels and clear focus. Preserve warm light, dark and system modes, responsive small screens and advanced controls without clutter. Keep the public experience neutral and the private Elcomware pack separate. Use ports and adapters across internal/domain, application, ports, adapters, infrastructure and bootstrap. Preserve Wails desktop, server and mobile portability.

**Future maths commission.** Wait for the owner's cue. Read the full chapter notes and proposed wheel lesson in [SS6 handover](Verso-SS6-Handover.md#future-commission--an-original-maths-lesson-made-in-verso). The [reference](https://www.youtube.com/watch?v=Qp3fHiyssD4) runs 24:13. SS5 sampled selected sections. Make an original lesson completely within Verso. First prove linked editable measurements, labels, motion and teaching in a 30–60 second project. Add missing reusable tools in the editor. Before scripting a longer project revisit the 1,200-second ceiling, 150 scenes, 15-second clip cap, tier rules, Go validation, memory, cancellation, long audio, exports and portable size limit. Keep this parked while other work is active.

## 6. End each increment cleanly

Report what changed, what was actually checked, any unresolved issue and the verified GitHub link. Keep messages short. Save private outputs in the Social Studio Library and development code in GitHub. Never claim artistic approval or device certification from passing automated tests. Before another session switch update the handover and prompt, fetch current branch heads and verify each deliverable can be recovered.
