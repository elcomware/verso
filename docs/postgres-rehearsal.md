# Private PostgreSQL restore rehearsal · EW-050

The opt-in Linux test mounts Verso's Go project API over the PostgreSQL adapter. The host selects an authenticated workspace key for each store. Each query includes that workspace. Project IDs can be reused by another workspace without reading or deleting its drafts. Revision checks protect updates and deletes.

The existing durable SQLite planner keeps the private job snapshots and PNGs. The rehearsal starts the planner with provider connections and automatic publishing disabled. PostgreSQL runs on a temporary loopback port with a fresh password. The test uses disposable databases and creates no real accounts or social connections.

## Reproduce

Use a non-root Linux account with the Go version required by the repository, PostgreSQL server and client tools on PATH, and one allowed CPU. The run below used the PostgreSQL 16.2 binaries from an isolated pgserver 0.1.4 installation. The driver is pinned in a temporary copy of the module files so ordinary Verso builds acquire no PostgreSQL dependency.

Run from the repository root. Change CPU 0 if the machine has a different allowed CPU set.

```bash
set -eu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp go.mod "$work/pg.mod"
cp go.sum "$work/pg.sum"
go mod edit -modfile="$work/pg.mod" -require=github.com/lib/pq@v1.10.9
go mod download -modfile="$work/pg.mod" github.com/lib/pq
go test -c -modfile="$work/pg.mod" -tags server,postgres_integration \
  -o "$work/probe" ./internal/infrastructure/database/postgres
(
  cd internal/infrastructure/database/postgres
  GOMAXPROCS=1 GOMEMLIMIT=128MiB taskset -c 0 "$work/probe" -test.v -test.timeout=45s
)
```

## Isolated server option · EW-050 remains in review

The server now accepts `-project-store=postgres` for a **single-user Linux staging rehearsal**. Default startup still uses SQLite. The desktop binary and ordinary Go module files are unchanged. Use an isolated OS account and a fresh browser profile on a single-user machine. The local web server retains its loopback and same-origin checks. Anyone with access to that loopback listener can use the local guest interface. It provides no hosted authentication or multi-user network service. Never forward this port.

The staging host uses its own `postgres-stage` directory beneath `-data`. It does not migrate or import a normal profile. Each local workspace gets a random namespace held in its private SQLite database. HTTP callers cannot choose that key. The normal workspace bridge controls client switching and rejects stale generations. PostgreSQL holds project documents and a database identity. SQLite keeps the workspace mapping, queue, reminder images, kits, articles and local pack state. Original file paths and media are still local. Stop the host before copying the whole staging directory together with the corresponding PostgreSQL dump. Preserve the database identity and keep test restores separate from live data. Mismatched databases are refused.

Use an all-features test frontend with the planner and local workspaces enabled. Commercial, connected account, publisher, configured licensing and external pack directory configurations are incompatible with this guest rehearsal. The stage has no provider connections, automatic publishing, cloud sync, Google sign-in, Drive or online media endpoints. The shared UI can still show options unavailable on this isolated host.

### Run against a prepared local database

Use a dedicated empty local database owned by a non-superuser test role matching the OS user. Configure peer authentication on a trusted Unix socket, port 5432. Start in a clean shell without PG-prefixed environment variables. The server accepts only an absolute socket directory and a lowercase database name. It never takes a DSN through the browser or command line. Explicit staging variables without the matching mode, unavailable drivers, missing sockets and invalid configurations fail startup. Project errors do not trigger a switch to SQLite.

The build below reuses the temporary module approach above. It expects an existing embedded frontend and a locally cached, verified copy of the pinned Go driver. Adjust the example socket path and database name to the prepared local test instance. Use a dedicated, unused port with a fresh browser profile.

```bash
set -eu
work=$(mktemp -d)
cp go.mod "$work/pg.mod"
cp go.sum "$work/pg.sum"
go mod edit -modfile="$work/pg.mod" -require=github.com/lib/pq@v1.10.9
GOPROXY=off go mod download -modfile="$work/pg.mod" github.com/lib/pq
GOPROXY=off CGO_ENABLED=0 go build -modfile="$work/pg.mod" \
  -tags server,postgres_integration -o "$work/stage" .
STUDIO_PROJECT_PG_SOCKET=/var/run/postgresql \
STUDIO_PROJECT_PG_DATABASE=verso_rehearsal \
  "$work/stage" -port 7981 -data "$work/profile" -project-store=postgres
```
