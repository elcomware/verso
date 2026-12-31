# SS8/P3 — shared engines · ss8/p3-engines

Codex · verified locally, not integrated. Resumed a60f45b via canonical 099a272; setup 91f8725 merged at 4d65cfb. Only `.verso` projects and `.versopack` collections. No new standalone formats.

## Tested capability matrix

| Source | Editable | Static / playback / limits |
|---|---|---|
| SVG paths + drawing JSON | Per-stroke timing, order, path, pen/hand, colour and erase on existing object tracks | Eight Collection 02 recipes; PNG appearance for design. Raster reveal is not reconstructed ink. |
| Layered SVG + compatible rotation JSON | Two rigs, four actions → grouped PNG parts with sampled transform keys (128/layer), opacity and easing | Original SVG, hierarchy and motions stay in library. Copies play independently, not live skeletons. No arbitrary Lottie/PSD or sprite-sheet rig inference. |
| Direct GLB or installed model | Placement, orbit, light, clip choice, trim continuity | Mesh/material/skin and embedded clips are playback only. PNG still, outline and eight-frame strip are derivatives. No retargeting or modelling. Embedded glTF 2 only, 32 MiB, 16 MP, 500k triangles. External buffers, sparse/compressed geometry and unsupported required extensions rejected. |
| Native illustrated/3D, footage + sound | Existing performance, camera, stage framing, timeline, captions, levels and narration | MP4 screen capture + overlays, WAV cue. Scripts are not recordings. No new TTS. Codec availability varies. |

## Evidence and handoff

- `bash scripts/dev-check.sh full model-editor shared-engines illustrated-cast stage-film moon-film timeline-edit audio-cuts captions` passed: 560 frontend tests, Vite, Go domain/server/purego, vet, local holds/docs. Earlier stage reload timeout cleared on full rerun. Portable/offline, creative-packs, video modes/object motion also passed. Set SS8_COLLECTION for optional installed-pack UI. Ignored proofs: frontend/test-results/p3-verified and p3-framed. All five owner MP4s played and sought offline.

- [Shared engine suite](../../../frontend/tests/e2e/shared-engines.e2e.mjs): four original offline round trips, seek and H.264; decoded 750 ms cue at 750.04 ms. Independent textured object and skinned greeting. Linux Chromium/SwiftShader; CPU flat proof ≤30k triangles, no textures. Desktop dark and 390px light. Physical GPUs, mobile, owner sign, voice naturalness and Drive model sync unverified or unavailable.
- [Owner intake](../../../frontend/tests/e2e/versopack-intake.e2e.mjs): disposable storage, seven packs, 38 assets, 17 projects plus scoped poster. Reviewed four 1080p films (14/14/21/10 s) and 28 s Collection 02 proof (drawing, two actions, four GLBs). Original presenters overlap right-side text: use Left half framing on copies. Keep original packs unchanged; polish starter defaults in P4.
- P4: integrate **curated** neutral built-ins, **provider** search/explicit download, **private user** imports and **generated/native** work through one registry. Validate dependencies; retain source bytes, IDs, attribution, URL, author, licence, commercial/redistribution terms and derivative links. Preview/API access is not permission. Cache permitted files for offline use; no host dependency or implicit installation. Model originals travel by hash; pack SVG source editing requires the library, not just baked layers.
- No distribution clearance, CI, deployment, live accounts or release. Keep private materials and QA exports ignored.
