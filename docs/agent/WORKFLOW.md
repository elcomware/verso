# Local-first workflow (all agents)

## Start/resume
For the owner's existing clone, inspect git status -sb and git remote -v. If the remote is still the former elcomware/social-studio URL, update only that confirmed origin to https://github.com/elcomware/verso.git. Fetch origin --prune. Until configuration PR #12 merges, create ss8/p1-assets from origin/chore/local-agent-workflow (once); after merge use verified origin/main. If the branch exists, inspect and resume it instead of recreating it. A separate worktree is safest if old local work must be retained: git worktree add -b ss8/p1-assets ../verso-ss8 origin/chore/local-agent-workflow. Never reset, force-switch, or discard existing local work. Before integrating SS8, reconcile latest main and PR #12 without losing the setup commit or concurrent work.

Use authorised GitHub clone, open repo root in Codex/VS Code. Go 1.26.x, Node 22.18+ or 24, npm, Python 3, Git, Chromium, FFmpeg/ffprobe; native prerequisites in [native guide](../native.md). Once per fresh worktree:
```sh
go mod download
npm --prefix frontend ci
npm --prefix frontend exec -- playwright install chromium
```
Re-run setup only when necessary. Retain caches. Parallel tasks use separate branches/worktrees, e.g. git worktree add -b ss8/p1-assets ../verso-p1 origin/main after fetch and branch existence check. Separate ports, profiles and outputs. Never use production data.

## Local checks
```sh
bash scripts/dev-check.sh quick
bash scripts/dev-check.sh full
bash scripts/dev-check.sh full creative-library editor-fit
```
Quick: frontend tests and Go domain tests. Full: frontend tests/build, Go server and purego tests, vet, asset/doc/release consistency and server build. Named args run browser acceptance (needs Chromium); runner uses disposable data; set separate STUDIO_PORT and STUDIO_RESULTS per worktree. Use focused package/individual Node tests during iteration. Native/Android/release checks remain in existing packaging guides. Launch built web editor with bin/verso-server -port 7816 -data "$(mktemp -d)" and a fresh browser profile. Stop when done.

## Context and progression
Root AGENTS.md is the common contract; Claude reads CLAUDE.md pointing to it. Other agents should be explicitly pointed at AGENTS.md. Keep automatic guidance short. Codex discovers instructions once per session along root-to-start-directory; restart after significant changes. Git ignore is not an agent access barrier; use targeted searches. Keep bulk/private downloads in .local/assets, not blanket GLB/ZIP ignores that hide valid tracked fixtures.

One branch/PR per coherent milestone or independent task. On multi-session work maintain one branch-specific docs/agent/checkpoints/<task-id>.md (under 500 words; replace stale status):
- Task ID, phase, branch/base commit, status and ownership.
- Completed acceptance items; changed entry points; commands/results; artifact locations.
- Remaining items, failing checks, decisions/blockers, dependencies and next first action.
Checkpoint before session change and commit with work. Git history is audit log. Integration folds evidence into spec/open-work and updates START. Not every agent edits START. Never discard uncommitted changes.

## Codex settings
Model/reasoning user-controlled: medium for routine work, high for complex architecture/review. Avoid always-on MCP overload. Fresh threads at milestones, not every small fix. Optional settings belong in documented local user config; no shared credentials or unsafe auto-approval. Verify discovery from repo root with read-only prompt: "List active project instructions and next milestone." Do not increase context limits just for old handovers.

## Integration
Focused checks locally; full affected checks and browser proofs before milestone PR. CI at integration/release checkpoints, not per local edit. Respect existing required checks and parallel OCI work; do not disable protections. Integrator checks refs, ownership, dependencies, migration, rights and release holds; merges only verified branches. Never force-push or remove unmerged/retained branches.
