# Start here — Verso
30 December 2026. Integration-owned index; not a transcript.

- Next: **SS8/P1 universal asset foundation**. Read overview, P1 (including **mandatory final .verso/.versopack file formats now**, storage/portability) and common gates in [SS8 spec](../specs/SS8-Universal-Creative-Core.md). No SS8 implementation claimed. P2 covers editable static/editorial templates and separate immutable official starter projects (create independent user copies); P3 explicitly covers whiteboard/doodle, 2D, 3D and video/audio; P4 integrates all formats.
- Baseline: main includes SS6 character/teaching work (PR #9, 57fa6dab) and downloadable EN/FR voices and optional ElevenLabs (PRs #10–11, f7b26a4 at checkpoint). Verify latest main before branching. Voice quality/real devices still need evidence.
- Local start: use verified current main once PR #12 merges; until then use latest origin/chore/local-agent-workflow as the SS8 base and keep its integration dependency visible. See [WORKFLOW](WORKFLOW.md) for existing-clone commands.
- Parallel work: OCI runner branch claude/project-thread-y8o1yd; coordinate before editing CI. Old ss7/creative-library may be stale; compare before reuse. Preserve owner-retained backups.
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
