# Verso — shared engineering instructions

Verso (formerly Social Studio) is Elcomware's private, bilingual, desktop-first creative and publishing app: Go 1.26, Wails 3, React 19/TypeScript, SQLite, web and mobile hosts.

## Starting a task
- Read the current request and [START](docs/agent/START.md) for the active milestone. For unrelated assignments, read only the relevant documents. Historical handovers are references, not required reading.
- Check git status, current branch and relevant changes. Fetch once at new milestones; branch from verified current main (or the documented pending setup base) or resume the assigned branch. Use separate worktrees for parallel agents and coordinate ownership. Never overwrite another agent's changes.
- Use targeted git ls-files, git grep or rg; read relevant ranges, not all source. Avoid generated output, dependencies, private fixtures, large media and full logs.

## Engineering contract
- Follow [architecture](docs/architecture.md): domain independent of transport/SDKs/storage; application through ports; adapters/bootstrap assemble hosts. Shared frontend UI in frontend/src/ui, feature modules in frontend/src/features, host contracts in ports/adapters. Extend existing systems rather than duplicate them.
- Preserve project IDs, schemas, ordinary media imports, migrations, installed identity, offline operation, EN/FR, plan gates and user data. Match Go/TS validators and round-trip tests when shared contracts change.
- **Final native file formats:** `.verso` for every complete editable project (all creative types) and `.versopack` for every installable building-block or starter-project collection. Implement centralized versioned ZIP codecs/validation under SS8/P1; see [canonical contract](docs/specs/SS8-Universal-Creative-Core.md). Do not emit or register legacy `.ewstudio`, temporary `.vsx`/`.vpx`, or generic ZIP as native project/pack extensions. Convert retained development fixtures in place; never discard writable user projects or normal media/render exports. Existing SS8 work on temporary suffixes must be reconciled, not restarted.
- All creative formats share the asset catalog, editable composition model and engines. Separate asset data from rendering code; retain procedural character, whiteboard/doodle, 2D, 3D and video engines; use shared asset and timeline contracts rather than duplicated mode-specific stores.
- Mature accessible responsive UI, keyboard/touch, light/dark/system; reuse shell, tokens and controls. Verify desktop and narrow layouts. Keep customer defaults neutral and private Elcomware assets separate.
- Never commit secrets, personal data, unlicensed assets, profiles, logs or generated packages. No real publication, paid purchase, production deployment or account changes without approval. Validate downloads and rights.

## Execute and verify
- Make the smallest coherent change; focused tests first, then affected broader checks. Install dependencies only when missing or manifests change. Use bash scripts/dev-check.sh quick or full ([workflow](docs/agent/WORKFLOW.md)). Verify actual UI/export where relevant. Do not claim unrun tests passed.
- For multi-step work use the assigned spec and a short branch checkpoint per [workflow](docs/agent/WORKFLOW.md). Update the active milestone index only on integration.
- Commit logical verified increments, review diff and push normal branch updates when requested. Main stays stable; integrate via reviewed PR. Never force-push or delete branches without verifying ownership/ancestry. Local checks, CI and release gates are distinct.
- Report completed work, evidence, remaining failures and next actionable task. Avoid redundant plans and repeated context summaries.
