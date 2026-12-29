# Verso · SS5 → SS6 engineering and creative handover

29 December 2026 · Private project · Social Studio is the historical name of Verso.

## Start with the correct code

The source of truth is [elcomware/verso](https://github.com/elcomware/verso), branch [ss5/carousel-3](https://github.com/elcomware/verso/tree/ss5/carousel-3). The name predates the animation work. The tested source checkpoint is `4d3f87a99d94f0ced0622063bb8db69b15d54194`. These two handover documents follow it in a documentation commit. Fetch the current tip and verify ancestry before editing. The SS5 starter at `7f60a0d6` and its incremental recovery ZIP are historical. Restoring them over the current tree would lose work.

```sh
git clone --branch ss5/carousel-3 https://github.com/elcomware/verso.git
cd verso
git fetch origin --prune
git status --short --branch
git merge-base --is-ancestor 4d3f87a99d94f0ced0622063bb8db69b15d54194 HEAD
git log -5 --oneline --decorate
git rev-list --left-right --count origin/main...HEAD
```

For an existing checkout, inspect uncommitted changes and remote branches first. If the integration agent already merged or deleted this branch, verify the merged tree, including both regression tests, before starting from the integrated branch. A squash may change the commit IDs. Preserve collaborators' work. Never force-push. If only GitHub file tools are available, work from the exact current remote tree and preserve all untouched paths. SS5 used a partial working snapshot. Always rebuild from the complete remote tree.

An independent agent owns integration into `main`. At the final SS5 review, [PR #4](https://github.com/elcomware/verso/pull/4) had moved main to `0e5c177c6c05558efd46d8a3ac6afbf277a43422`. It integrated the **earlier** presenter work through `4f062ecfcfd17ee20355b64fd6cdadf87cdecbec`. The next three source commits still belonged to the character branch at that check.

| Commit after the shared base | What to preserve on integration |
| --- | --- |
| `42fcc726` | Shared full-body rig for custom actors in both finishes, gait, face, hands and tailoring |
| `951551ed` | Timeline continuity, independent facial and body choices, geometry caching |
| `4d3f87a9` | Longer replacement speech after a cut and saved names after switching style, including regression tests |

The comparison from that shared base showed 73 changed paths on main and 35 on the SS5 side, including both handover files, with no common paths. Recheck before integration. Run the tests on the combined tree even if Git finds no textual conflict. SS5 did not merge, deploy or change billing. Commit in small tested increments and verify each push on GitHub.

## What the owner expects next

**Improve the shared character engine first.** Ada and Eli are visual benchmarks for any character a teacher or creator can build. Keep the library at its current size until the owner accepts motion and appearance. A polished one-off movie cannot establish the engine's quality.

The target is an ordinary teacher creating a presenter, adding a voice, pointing at a diagram, changing the camera, then sharing an editable lesson without knowing rigging. The same workflow should serve a small business or creator on a laptop or phone. Keep manual controls available, use local rendering and adapt preview cost to the device. Do not add a mandatory AI service, gaming GPU, or external renderer.

The reference woman has short dark swept hair, hoop earrings, an emerald blazer, a ribbed cream neck, tailored trousers and loafers. The man has swept brown hair, tortoiseshell glasses, light stubble, a green overshirt, knit top, dark trousers and white trainers. Compare the supplied studio portraits, isolated figures and front, three-quarter, side and back sheets. The source agent confirmed they were raster images and generated clips. There are no layered source drawings, skin weights, editable 3D meshes, motion capture files or facial rigs to import. Use them to judge proportions, shading and acting. Never splice the clips into an output, pivot a flat cutout or hide a switch to Classic in a turn.

### Reproduce the baseline

In the owner's Social Studio Library, look for these files by exact name. They are private review material, separate from the repository.

| File | Use |
| --- | --- |
| `Verso-Character-Workshop.ewstudio` | Open as a portable project in a clean profile. Four editable nine-second scenes with voices, Ada in ink, Eli in portrait and Tari performing the same action in both styles. |
| `Verso-Ada-Studio.mp4` and `Verso-Eli-Studio.mp4` | Last individual 1080p30 checks, before the final regression fixes. Video came from Verso. The audio was converted from Opus to AAC for compatibility. |
| `Verso-Character-Styles.mp4` | Side-by-side comparison assembled outside the editor from real engine frames. This is a review aid. The future maths film must be produced entirely inside Verso. |

If the project is unavailable, open **Video → 2D animation or 3D studio → Solo presenter → Characters → Build your own character**. Choose **Base → Drawing style → Illustrated 2D** or **Cinematic 3D**. Pick a build, skin, hair, face and clothes. Name it and use **Save and use**. Inspect **3D stage** for action, expression, camera, move, backdrop and voice matching. Add spoken audio and match it again after changing its timing. Use a wide view to see both feet and a close view to see the lips. Save, reopen and switch style in just the current scene. Reopen **Customise** and verify the saved name remains.

## Architecture and completed work

The common editor uses React 19, TypeScript and Vite with a Go domain, SQLite and Wails 3 desktop host. The web server embeds the built editor. Keep host-specific adapters separate and preserve older projects. No stack rewrite was approved. The paths below are relative to `frontend/src/features/` except where marked.

| Concern | Start here |
| --- | --- |
| Shared workspace and timeline | `video/StudioModes.tsx`, `video/MotionView.tsx`, `video/clipEdits.ts`, `video/performance/`, `animation/timing.ts`. Edit, Doodle, 2D animation and 3D studio share timing. |
| Character data and shelf | `video/characters/{parts,wardrobe,labels}.ts`, `CharacterLibrary.tsx`, `Portrait.tsx`. The scene stores a copy. Editing a saved character must leave earlier shots intact. Project and local workspace shelves can differ. |
| Renderer selection | `video/motion.ts` → `video/premium/render.ts` → `video/native/render.ts` for `castStyle: 'body'`. Both finishes draw a spatial body. `look.finish` selects `ink` or `portrait`. Keep name and preset IDs out of motion logic. |
| Acting and appearance | `video/native/pose.ts` computes the timed performance, feet and limb targets. See `speech.ts`, `expression.ts`, `face.ts`, `hair.ts`, `limbs.ts`, `clothes.ts` and `pattern.ts`. Lighting, mesh creation and CPU/WebGL paths live in `video/stage3d/{geometry,renderer,portraitLight}.ts`. |
| Controls and validation | `video/stage3d/{StageControls.tsx,characterDirection.ts,validateStage.ts,voiceCurve.ts}`. Mirror schema changes in root `internal/domain/project/{stage,characters}.go`. Check JSON round trips and legacy scenes in both languages. |
| Media and delivery | `video/{audioMix,motionAudio,encode}.ts`, `projects/portable.ts` for `makeBackup` and `openBackup`. Verify preflight, native export, fresh-profile reopen and missing assets. |

The full-body renderer supports solo performance, walking, turning, talking, pointing and waving. It has adjustable build, face, hair, accessories, clothes, gaze, fingers, camera and lighting. Illustrated 2D is an ink treatment of the same spatial pose as Cinematic 3D. It is still stylised. Classic supports the existing pair workflow. Older presentation scenes may use edition-specific illustrations and props. Preserve those projects without treating that path as the new full-body system. Rigged prop handling, a complete facial rig, lifelike fabric, a premium two-person stage and reference-level acting are still open.

The voice analysis estimates seven acoustic categories, coded 0–6. It does not recognise exact spoken phonemes. Keep timeline sampling deterministic across playback, seek and export. `takeStart` and `takeDuration` preserve body and camera time after edits, while `voiceStart` can differ. The last fix holds the end pose but lets lips finish a longer replacement voice. Its regression cuts a nine-second shot at seven seconds, extends the tail to five and checks jaw, lip seal and held pose. The second fix preserves a custom character's name during a scene-only finish change without silently rewriting the shelf.

### First implementation pass for SS6

1. Reproduce the least convincing joint in a wide shot at normal speed, quarter speed and frame by frame. Start with heel contact, transfer through the hips, knee direction, arm swing and shoulder seams during a turn. Inspect the hand at the end of a point. Record a baseline before edits.
2. Address the defect in the shared pose, geometry or deformation code. Maintain volume when bending elbows and knees. Anchor the supporting foot in world space until toe-off. Keep eye lead, head, spine and hips slightly offset. Avoid instantaneous flips when the elbow or knee straightens. Test narrow and broad builds, both finishes and a new user-created variant.
3. Then refine face and clothing. Check eyelids, gaze targets, lip closures and asymmetry in speech, jaw and cheek continuity, glasses, collar, lapel folds, hair and fabric settling. Keep secondary motion reproducible when scrubbing backwards. Add a reusable grip and contact target for tablet, stylus or notebook before showing a handheld prop.
4. Render actual clips in Verso for the owner. Include an uninterrupted full-body walk, turn and stop, a spoken close-up, and a gesture at a visible target. Prove reuse with the same custom performer in both finishes. Preserve new scenes in an editable backup and reopen on a clean profile. Report remaining defects honestly. No expansion until approved.

## Build, tests and limits of the evidence

Use the repository lockfile, current Node 22.x and Go 1.26.x. From the root of a **full** checkout, install dependencies and build the frontend before the embedded server. Run acceptance on a disposable profile.

```sh
(cd frontend && npm ci && npm test && npm run build)
go test ./internal/domain/project
bash packaging/build/server.sh
(cd frontend && npx playwright install chromium)
bash packaging/checks/acceptance.sh character-library
```

If Chromium is installed, set `STUDIO_BROWSER` to its executable and skip the install. For deeper changes add focused suites such as `video-modes`, `stage-film`, `timeline-edit`, `portable`, `drive-complete` and `h264-export`. The integration agent should also run the complete CI matrix and check the desktop build. Do not use a customer account for acceptance.

- Closing checks passed for 505 frontend unit and feature tests, Go project tests, TypeScript and Vite production build, loopback server build and Chromium `character-library` acceptance. The suite includes a 390 px viewport. The partial snapshot omitted `frontend/src/features/video/films/firstline/narrator.mp3`, so Vite warned about an unrelated starter. GitHub returned a binary at that path. Verify playback in a full checkout. This was a targeted checkout test. Release certification remains open.
- Regression coverage includes `frontend/tests/unit/{body-gait,body-split,native-performance,character-library,character-engine}.test.mjs`, `frontend/tests/e2e/character-library.e2e.mjs` and `internal/domain/project/stage_take_test.go`. Earlier checks matched 30 sampled cut frames pixel for pixel and compared 270 samples of the same performance across finishes. Visual approval is separate.
- Earlier hosted CPU-only 640 × 360 measurements for the two cases were roughly 22 and 20 ms median, with 48 and 55 ms at the 90th percentile. Two competing software exports took about 266 and 339 seconds for nine seconds each at 1080p30. These are warning signs for export cost. Geometry caching cut upload volume on two samples. Do not equate this with a measured playback speedup.
- A useful physical test target is Linux Mint, a dual-core i5-7300U, 16 GB RAM and Intel HD 620. The owner's diagnostic also listed llvmpipe. Detect the actual render path, warn about slow software rendering and preserve full export detail. Measure on a budget phone too. Neither device is certified. Record frame times, peak memory, export duration and audio drift. Do not promise universal 60 fps.

## Future commission · an original maths lesson made in Verso

The owner will signal when to start production. SS5 sampled [Aion's 6 Pillars of Mathematics | Everything Is Connected](https://www.youtube.com/watch?v=Qp3fHiyssD4) and reviewed its chapter structure. It runs 24:13. One circle connects six fields. Dark backgrounds, fine lines, restrained colours and evolving labelled diagrams keep attention on relationships. Examples sampled included shape counts next to equations, a very small increase in a radius, and a multicolour circle on axes. This was a selective review. Revisit the relevant sections for timing before storyboarding.

| Reference time | Topic |
| --- | --- |
| 00:00 / 02:28 | Opening and foundations |
| 05:43 / 08:40 | Numbers and π, then symmetry and algebra |
| 12:08 / 14:55 | Geometry and topology, then calculus |
| 18:14 / 21:18 / 23:12 | Probability and statistics, synthesis and close |

**Creative proposal, pending the owner's cue** — *One wheel, six questions*. A bicycle rolls through a chalk mark. Ask how far it travels in one turn. Let the learner predict, then unroll the rim against a ruler. The same editable wheel can reveal definitions, the diameter ratio, rotational symmetry, a loop that can be stretched, the changing area of a growing disk and the distribution of repeated measurements. End with a question learners can test using a real wheel. Use brief narration, captions, breathing room for predictions and consistent colour plus labels for each quantity. Write original words, diagrams, scene order and sound.

**Production rule** — create, animate, voice, edit, caption and export inside Verso. Build missing tools as reusable editor features first. Leave every visual, value, action and timing editable. Keep source footage, music, screenshots and outside compositing out of this film.

1. Inventory what Verso already offers. Start with a 30–60 second in-app proof. A teacher changes one radius and the diagram, label, wheel travel and unrolling path must stay in sync. Check no-slip motion against distance = radius × angle in radians. Show the component working again with a different design.
2. Useful missing features to assess include linked measurements and units, anchored formula labels, parametric arcs and paths, traces, graph axes, a reproducible experiment with a seed, and continuity across cuts. Implement only genuine gaps. Verify values numerically, at several aspect ratios and on a small screen.
3. Save and reopen the project in a fresh profile without relinking. Check captions, audio synchronisation and native MP4 export. Deliver the editable template, shared parts and actual Verso export.
4. Resolve duration **before** scripting the full lesson. `frontend/src/features/plans/plans.ts` currently allows at most 150 scenes and 1,200 seconds, subject to plan limits. `animation/timing.ts` caps individual clips at 15 seconds. The reference exceeds the total by 253 seconds. A tighter original lesson can fit. If the intended duration needs more, review project validation in Go and TypeScript, export memory, progress and cancellation, storage, device checks and plan controls together. Test exact boundaries, long audio, recovery and the 256 MiB portable archive limit. Avoid silent truncation or bypassing access rules.

## Preserve existing product decisions

- Write, Design, Video and Publish share tools where practical. Pages and Layers belong on the left by default, Inspector on the right. Preserve independent folding, resizing, user positioning where supported, touch drawers, English and French, warm light and dark themes and brand controls. Keep advanced controls out of the novice's way.
- Preserve independent trimming, splitting, undo, clip selection, text overlays, subtitles and timeline resizing. Keep 12 independently removable audio slots, four each for Music, Voiceover and Sound effects. Test a fresh restore including original videos, all audio settings, animations and project characters. Check optional Google sign-in and Drive separately from local portable backups. SS5's closing tests did not verify live cross-device sync or purchases.
- Preserve Free, Mini, Max and Ultimate policy, including catalogue and per-action checks in `frontend/src/features/plans/`, root `features.json` and server enforcement. Only Verso administrators control plan assignments. Customers can browse before a locked action explains the required plan. Keep private assets separate. Do not publish secrets, change live payment configuration or deploy as part of character work.
- Carousel 3, Indigo Wave, is an earlier milestone. The pending families include purple and lime numbered editorial cards, white and lavender curves, green graph paper and tickets, lime circular photo frames, and navy flowing gradients. Rebuild reusable editable parts from references, demonstrate reuse in a genuinely different layout, then explore constraint-based suggestions. Never import screenshot artefacts or watermarks. Keep this backlog behind the active character brief unless the owner reprioritises it.
- Keep updates short. Give the owner real exported clips to judge motion. Use stills or PDF for UI reviews when requested. Keep private media and test output out of Git. Distinguish test results, remaining quality gaps and proposed features.
