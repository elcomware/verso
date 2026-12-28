# Verso

Verso is a bilingual editor for posts, carousels, infographics, diagrams, video, articles and books. Open **New content** to start with a blank format, template or the offline Verso Agent. Write, Design, Video and Publish share a project. Use **Home** for the release schedule and **My projects** for saved work. Find free media through the Media library.

[First campaign](docs/verso-quickstart.md) · [Première campagne](docs/verso-quickstart-fr.md) · [Private handover](docs/HANDOVER.md) · [Open work](docs/open-work.md)

**Private development.** Public release, paid checkout and live publishing remain on hold. Read the [release register](docs/launch-review.md) and [private resource rules](docs/private-resources.md). Keep company assets, user data, keys and test profiles separate from customer bundles.

## Run from source

Use Go 1.26.x, Node 22.18+ or 24, and npm. Configure included modules in [features.json](features.json) following the [edition guide](docs/release-features.md). The server embeds the compiled editor. Rebuild after changing it.

```sh
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
go test -race -tags server ./...
CGO_ENABLED=0 go test -tags purego ./...
python3 packaging/release/launch-review.py --check
python3 packaging/checks/check-docs.py
go run -tags server .
```

Follow the [native guide](docs/native.md) for desktop, mobile and browser tests. The [performance guide](docs/performance.md) covers typing, drag, memory and export checks.

## Operating guides

- [Verso Agent](docs/verso-agent.md) uses local rules by default. See the [English and French writing reference](docs/writing-reference.md) and [provider controls](docs/ai-providers.md).
- [Workspaces and storage](docs/workspace-storage.md), [organisations](docs/organisations.md) and [account sync](docs/accounts.md) cover local projects and moving work between devices. Google sign-in, [Drive access](docs/DRIVE-API.md) and social account permissions are separate decisions.
- [Brand kits](docs/kits.md), [export watermarks](docs/export-watermarks.md), [media](docs/online-media.md), [pack review](docs/pack-review.md) and [asset rights](docs/asset-review.md) cover content and distribution.
- [Plan policy](docs/plan-policy.md) covers Free, Mini, Max and Ultimate. See the [direct checkout adapter](docs/freemius-adapter.md) for operator setup and private validation.
- [Publishing](docs/publishing.md) covers delivery, consent and queue behaviour. Use [manual profiles](docs/social-profiles.md) in local tests. Automatic delivery depends on the running host and approved access. A queued job is local to its host.

## Code map

See the [architecture and test guide](docs/architecture.md) for the dependency rules, provider settings and test commands.

- The editor starts in `main.go` and the separate account service starts in `cmd/accounts/main.go`.
- `internal/domain` holds rules. `internal/application` runs use cases through the interfaces in `internal/ports`. The process starts through `internal/bootstrap`, with host and integration code in `internal/adapters` and provider factories in `internal/infrastructure`.
- `frontend/src/app` composes the shell. `frontend/src/features` groups editor and workspace capabilities. `frontend/src/verso-agent` owns the offline writing engine.
- `frontend/tests` separates unit, feature and end-to-end suites. Build tooling lives under `frontend/tooling`. See the [packaging guide](packaging/README.md) for platform builds and release checks.
