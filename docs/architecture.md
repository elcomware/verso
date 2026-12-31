# Verso architecture and tests

## Where a change belongs

For a project save, the HTTP handler passes a project to the application service. The service validates the revision and document, then calls the project store. The database implementation controls the transaction. A test can substitute a store without opening a network listener or loading a database driver.

| Location | Owns |
| --- | --- |
| `internal/domain` | Project, publishing, plan, collection, article, book, video, media and telemetry rules |
| `internal/application` | Project operations, editorial changes, plan checks and the sync service |
| `internal/ports` | Contracts for projects, storage, sync, event recording, frames, audio and encoding |
| `internal/ports/hosting` | Process services that own HTTP and database handles |
| `internal/adapters` | Loopback server, Wails, account host, HTTP endpoints, publishing providers, import and export integrations |
| `internal/infrastructure` | Storage, migrations, seeds, journals, licensing, Google integration, generation and compiled release settings |
| `internal/bootstrap` | Assembly of process services from provider factories |
| `internal/testsupport` | Shared Go test fixtures |

Keep domain logic independent of transport, filesystem, provider SDKs and database drivers. Use cases may depend on the domain and core ports. The hosting interfaces sit outside that boundary. The bootstrap tests inspect imports across build tags and reject additional Go files at the executable roots.

The editor executable embeds the built frontend and passes the selected host entry function to bootstrap. The hosted accounts executable has its own process boundary. Device builds must exclude hosted organisation data. The editorial and publishing repositories own document revisions and queued deliveries. Some account, kit and media adapters still include persistence code. Keep transaction ownership explicit when extracting those repositories.

## Provider selection

| Setting | Behaviour |
| --- | --- |
| `STUDIO_PROJECT_STORE` | Defaults to `sqlite`. The server flag `-project-store` overrides the environment. The optional `postgres` rehearsal uses a separate local profile and leaves device state in SQLite. |
| `STUDIO_LOG_MODE` | Defaults to `file`. Setting `off` keeps panic handling and disables journal files and delivery. Native delivery needs a configured destination and consent. |
| `STUDIO_PAYMENTS` | Defaults to `auto`. Use `freemius` to require installation settings or `off` to disable direct activation and pack offers. Conflicting settings fail at startup. |

These settings select implementations. Configure feature inclusion and tier access separately in [the edition guide](release-features.md) and [the plan guide](plan-configuration.md). Follow the [PostgreSQL rehearsal](postgres-rehearsal.md) before selecting that store. Retain existing profile paths and migration identifiers.

## Frontend

`src/main.tsx` starts the app. Navigation, window controls and policy composition live in `src/app`. Put feature-specific components, styles and behaviour together in `src/features/<feature>`. Keep reusable controls in `src/ui`, host contracts in `src/ports` and their implementations in `src/adapters`. The [offline writing engine](verso-agent.md) remains independently testable under `src/verso-agent`. Build utilities live in `tooling`.

## Upgrade compatibility

Verso writes new brand kits, background packs and editorial drafts with Verso format tags. The importers accept the original tags and apply the same validators. Existing calendar reminders retain their identifiers when exported again.

Keep registered mobile and Linux application IDs, installed project associations, workspace headers, operator environment variables and browser storage keys stable. These identify the installed application and its data. See [native storage](native.md) for profile selection and [identity](verso-identity.md) for branding.

## How to verify a change

Run the following from the repository root after installing frontend dependencies. Build the frontend before compiling the host to embed current assets.

```sh
npm --prefix frontend run test:unit
npm --prefix frontend run test:feature
npm --prefix frontend run build
go test -tags server ./...
go test -tags server,commercial ./...
CGO_ENABLED=0 go test -tags purego ./...
go test -race -tags server ./...
go vet -tags server ./...
go build -tags server -o bin/verso-server .
npm --prefix frontend run test:e2e -- editor-fit book-layout
```

Unit tests exercise individual rules. Feature tests combine workflows and enforce source layout. Both are included in `npm --prefix frontend test`. The browser suites under `tests/e2e` use temporary workspaces. Omit the two example names to run the default set. Follow the [native guide](native.md) for browser prerequisites and the [performance guide](performance.md) for isolated measurements. Share fixtures and harnesses through `tests/fixtures` and `tests/helpers`.

Register every new browser suite in the runner or document its opt-in setup in the structure test. Keep live providers, personal workspaces and private resource folders out of test fixtures.

### SS8 review boundary

The native host, not a pack, browser preference or organization name, grants private access. The neutral build grants none. A private build may pin one approved offline client via the Go linker variable `github.com/elcomware/verso/internal/adapters/host.ownerWorkspaceID`. Scope checks are application controls, not DRM or publisher signatures. Do not distribute a provisioned build. Browser QA uses a test-only host substitute.

Workspace-bound operation generations invalidate pending reads on selection, permission or lifecycle changes. The library commits revisions in IndexedDB and mirrors only eligible originals. Project restore checks a per-workspace pending marker and rolls back staged clips/tracks on failure. This does not make filesystem, browser and SQLite writes a single transaction. Never delete shared content solely because a pack was uninstalled.
