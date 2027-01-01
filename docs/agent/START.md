# Start here — Verso

**Current work on the review/premium branch** · [Premium readiness before J01](checkpoints/premium-readiness.md) and [individual premium screen register](checkpoints/premium-screen-register.tsv). The owner explicitly paused J01 and the 12,965-story programme until the premium phase is ready. [J01 local continuation](checkpoints/j01-local.md) remains historical/resumable only after the gate.
SS8 P1–P4 and [Review 03](checkpoints/review-03-next.md) are integrated.
Preserve the [J01–J15 fix and retest cycle](checkpoints/review-03-after-ui.md), but do not advance it until the premium gate closes.
Keep private fixtures and evidence under ignored .local directories.

- [SS8 specification](../specs/SS8-Universal-Creative-Core.md) covers editable starters, creative media and integration.
- [Workflow](WORKFLOW.md) covers existing clones and branch coordination. Preserve both handoffs. Review CI separately from local acceptance.
- **Asset interoperability/product boundary:** Verso assembles and customises standard reusable assets, not a Photoshop/Blender/DAW replacement. Import SVG/PNG/JPEG/WebP, compatible layered 2D/sprite/whiteboard assets, GLB/glTF, audio/video and fonts using phased real capability adapters; no proprietary per-asset extensions. Only .verso projects and .versopack collections. Shared built-in, licensed external provider/download, user-import and generated/native sources; preserve original media and typed metadata, rights, editable vs static/playback capabilities; do not require the team to author all media or discard existing engines. See P1 interoperability table and acceptance in SS8 spec. Do not claim later P3 formats already supported.
- Owner fixtures: verso-creative-assets.zip, Japanese_Sign_06.glb and Verso-SS8-Editorial-Starter-Pack.versopack (five tagged photo/background candidates) and Verso-SS8-Premium-Asset-Collection-02.versopack (five packs, 25 reusable asset candidates including whiteboard, 2D and animated GLB) (obtain from owner/ChatGPT Library; store in ignored .local/assets/). Not required for automated tests; rights must be verified before redistribution.

- **FINAL owner decision: implement `.verso` universal editable project and `.versopack` installable pack now, within P1.** Supersedes temporary `.vsx`/`.vpx` due existing file associations. All creative types use .verso, including articles/books and 2D/3D/whiteboard/video. Packs contain .verso starter projects and typed assets. Clean break: retire obsolete native extensions, including .ewstudio and temporary .vsx/.vpx, with no permanent aliases; preserve actual user/project data, ordinary media imports, native schemas and render exports. If temporary constants/importers are already in work, reconcile them in place; do not restart completed milestones. The versioned manifest/checksum contract is unchanged. Seven final .versopack files and one standalone private Elcomware website-services poster `.verso` are available from the owner. 17 embedded projects + the standalone poster (18 total) have byte-identical project archive payloads; all new inventories/hashes verified. Full app import/install/round-trip pending. Use only the final files in ignored .local/assets/ for new intake; previous ZIP/VPX and VSX project deliveries superseded. Never delete unrelated user data. See the P1 specification.

- **New intake 03:** `Verso-SS8-Asset-Pack-03-Business-Editorial.versopack` (8 reusable assets), `Verso-SS8-Starter-Pack-01-Visual-Design.versopack` (6), `Verso-SS8-Starter-Pack-02-Motion-Animation.versopack` (4), `Verso-SS8-Starter-Pack-03-Writing.versopack` (2), `Verso-SS8-Starter-Pack-04-Elcomware-Private.versopack` (3 private adaptations, never public defaults). Store under ignored `.local/assets/`; intake and validate in P1/P2/P3 as assigned, not shipped yet. 13 visual/motion/private source documents passed actual main importProject validator; 4 writing language files passed actual native writing importer. Actual editor/playback/export and rights review pending. See supplemental intake 03 at end of SS8 spec; preserve local progress, don't restart P1.

| Task | Read as needed |
| --- | --- |
| Local commands, agent coordination | [WORKFLOW](WORKFLOW.md) |
| Architecture and testing | [architecture](../architecture.md), [packaging](../../packaging/README.md) |
| Product and pending acceptance | [README](../../README.md), [open work](../open-work.md), [release holds](../launch-review.md) |
| Assets/templates | [pack review](../pack-review.md), [rights](../asset-review.md); frontend/src/features/creative and catalog |
| Whiteboard, 2D/3D, video and character/math recovery | [SS7 historical handover](../handover/Verso-SS7-Handover.md) (older refs may be superseded) |
| Voice | Current voices acceptance suite and PRs #10–11; do not duplicate engine |

On integration update this index when next milestone changes. Resume a branch using its checkpoint in docs/agent/checkpoints/ if present; don't read all checkpoints.
