# Connecting a Verso installation to shared accounts

Sign in on each device with the same Google account. Each device gets its own revocable session. The account service owns the link to the subscription. Once linked from a direct desktop or web build, the plan is available to the other devices at their next check. Signing out ends the session on this installation. Unlinking changes access on **all** devices and does not cancel billing.

## Client configuration

Use one HTTPS service origin for all installations. Omit the `/v1` suffix. The Verso process reads `STUDIO_ACCOUNT_URL` at startup and falls back to the Go linker variable `main.accountURL`. Only the public URL belongs in a distributed build. Keep Google client secrets, the Freemius API token and social channel credentials out of application bundles.

Start the local browser editor against an account service on the same development machine.

```sh
STUDIO_ACCOUNT_URL=http://127.0.0.1:7892 go run -tags server .
```

For production builds, replace the example origin below. Follow [native.md](native.md) for the platform prerequisites and build the frontend first. The native script applies the same settings to Linux, Windows, macOS, Android and iOS.

```sh
export STUDIO_ACCOUNT_URL=https://accounts.example.org
export STUDIO_COMMERCIAL=true
bash packaging/build/native.sh linux
bash packaging/build/native.sh prepare
go build -tags server,commercial -ldflags="-s -w -X main.accountURL=$STUDIO_ACCOUNT_URL" -o bin/verso-server .
```

The `prepare` task generates the mobile projects. Run the actual Android or iOS packaging command with the same variables on the appropriate SDK host. The build scripts accept HTTPS origins with a DNS host, optional numeric port and simple path. By default the scripts produce pilot builds and embed no URL.

A commercial build refuses HTTP and sandbox grants. Development builds allow HTTP only at runtime for loopback addresses. The bridge rejects redirects, embedded credentials and query parameters. With no URL, Verso keeps the single-installation pilot path and local licensing rules. Configuring an origin disables any local preview unlock and local subscription fallback.

The browser editor still runs on loopback, one active account per process. Do not expose it as a shared internet application. A hosted editor needs per-browser server sessions and tenant storage. The separately deployed account service is the network-facing component.

## Local work and privacy

- Guest work stays in the existing database. Signed-in profiles use separate SQLite files per service origin and account ID. Only projects with explicit sync consent travel across installations. [Project handoff](accounts.md#optional-private-project-transfer-tests) covers scope, conflicts and offline use.
- The Go host saves a token in `accounts/<origin-hash>/device-session.json` under the private app data directory. The directory and file have owner-only permissions on Unix. Windows relies on the user's profile ACL. The file contains a bearer credential in plaintext. Exclude it from backups, support bundles and exports. Use separate OS logins on shared hardware and one running instance per data directory. Platform keychain integration remains a release hardening task.
- A service outage pauses Pro operations. An unexpired profile can keep editing locally. A rejected or expired session returns to the guest workspace on refresh. Signing out removes the local token even if the service cannot be reached. In that case remote revocation is unconfirmed.
- Store clients can retrieve their existing plan. The bridge blocks key activation and unlinking on Android and iOS and omits checkout URLs. Direct commercial clients accept a Freemius checkout URL from the configured account service.

## Publishing

Only the signed-in owner can see or use this installation's configured automatic channels. Set `STUDIO_PUBLISHER_ACCOUNT_ID` to that owner's verified 32-character account ID and restart the host. The local billing response includes this identifier. With the setting blank all shared-account profiles use manual handoff. See [publishing.md](publishing.md) for the separate provider settings.

Scheduling and dispatch both require a fresh server-side Pro check against the same account. Switching workspaces stops the old queue workers and closes the old database. Only the open profile processes deliveries. Review due and late items after signing back in. A provider may already have accepted a send in progress when sign-out began.

## Local editor protocol

Begin with `GET /api/billing`. Save its non-secret `X-Studio-Workspace` response header in memory. When present, include it on every subsequent API request. The header changes on login, logout and host restart. A stale request returns HTTP 409 with `workspaceChanged: true`. Reload the editor before using a new workspace and never replay stale edits into it.

| Endpoint | JSON fields | Action |
| --- | --- | --- |
| POST /api/account/google/start | mode set to login | Begin Google sign-in and keep the request ID in the bridge |
| POST /api/account/google/finish | Google confirmation code | Open the verified account’s local profile |
| POST /api/account/logout | empty object | End this device's session |
| POST /api/billing/activate | key | Link an eligible subscription to the signed-in account |
| POST /api/billing/deactivate | empty object | Unlink it across all devices |

Success returns a billing summary. The browser receives display fields and plan status. Service tokens stay in the Go process and private device storage. Errors use a local message.

## Project sync

The local editor uses the same workspace header for project requests. `GET /api/project-sync/{id}` reads the current revision, estimated bytes, enabled flag and sync state. It does not grant permission. Send `POST /api/project-sync/{id}` with `{"revision":1,"enabled":true}` using the reviewed local revision to opt in. Pass false to pause. Refresh the estimate after a stale revision error. `POST /api/project-sync` with `{}` reconciles the active account and preserves conflicts. Inspect `X-Studio-Sync` for local, pending, synced or conflict status.

The Go client calls the authenticated account service. `GET /v1/projects` lists revisions and deletion markers for the signed-in owner. `GET /v1/projects/{id}` reads a document. PUT and DELETE require a numeric `If-Match` cloud revision, initially zero for creation. Keep local and cloud revisions distinct. A stale client cannot replace a newer cloud version.

## Verification

Run `go test -race -tags server ./internal/adapters/host ./internal/adapters/accountbridge ./internal/adapters/publishing` and `go test -tags server,commercial ./internal/adapters/host ./internal/adapters/accountbridge`. The integration suite uses a real local account service with in-memory SQLite, a fake inbox and a test subscription provider. No external mail, payments or social sends occur.

## Versioned workspace contract for signed-in installations

The browser host and native request bridge share a private JSON API. Read the installation generation with `GET /api/billing` and retain its `X-Studio-Workspace` response header for requests. `GET /api/v1/workspaces` returns the authenticated personal workspace ID, role and available resources. It checks the account service on each request, including after revocation. Resource requests use `/api/v1/workspaces/{id}` followed by one of these paths.

| Path | Operations |
| --- | --- |
| `/projects` and `/projects/{project}` | GET summaries or a saved document. PUT a project using its current revision. DELETE with If-Match. |
| `/projects/{project}/sync` | GET status or POST a consent change with its local revision. |
| `/projects/{project}/revisions` and `/projects/{project}/revisions/{number}` | GET comparison metadata or an archived account version. POST a pinned decision to `/projects/{project}/resolve`. |
| `/projects/{project}/assets/{slot}/{part}` | GET original metadata at -1. GET or PUT a numbered piece after consent. |
| `/jobs` and `/jobs/due` | GET local queue entries or the due count. POST a delivery to the collection. |
| `/jobs/{job}` | DELETE to cancel. GET the media subresource. POST an eligible approve, withdraw, confirm, reconcile, replace or handoff action. |

The adapter reuses the project, media, history and publishing services with their existing limits. The ID in a request never opens another profile. A client must discard stale work after a workspace change. Keep offline saves on the local project route. Queue contents remain installation-specific. The pilot currently enrols the account owner only. Team membership administration, remote job hosting and shared editing are separate work.

Run `go test -tags server -race -run 'TestSignedWorkspaceContract|TestWorkspaceAllowedActions' ./internal/adapters/host ./internal/adapters/accountbridge`. The same operations run over net/http and the Wails request adapter in desktop and mobile configurations. These are simulated clients.
