# Private PostgreSQL restore rehearsal · EW-050

The opt-in Linux test mounts Studio's Go project API over the PostgreSQL adapter. The host selects an authenticated workspace key for each store. Each query includes that workspace. Project IDs can be reused by another workspace without reading or deleting its drafts. Revision checks protect updates and deletes.

The existing durable SQLite planner keeps the private job snapshots and PNGs. The rehearsal starts the planner with provider connections and automatic publishing disabled. PostgreSQL runs on a temporary loopback port with a fresh password. The test uses disposable databases and creates no real accounts or social connections.

## Reproduce

Use a non-root Linux account with the Go version required by the repository, PostgreSQL server and client tools on PATH, and one allowed CPU. The run below used the PostgreSQL 16.2 binaries from an isolated pgserver 0.1.4 installation. The driver is pinned in a temporary copy of the module files so ordinary Studio builds acquire no PostgreSQL dependency.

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
  -o "$work/probe" ./internal/adapters/postgres
(
  cd internal/adapters/postgres
  GOMAXPROCS=1 GOMEMLIMIT=128MiB taskset -c 0 "$work/probe" -test.v -test.timeout=45s
)
```

## Observations on Linux x64 · 27 December 2026

The final run finished in 2.38 seconds. The Go host and test client shared one process, using 0.439 CPU seconds and 21,188 KiB peak resident memory. PostgreSQL and utility processes are excluded from those two figures. CPU affinity applied to the test and its children. The 128 MiB Go memory target is soft. PostgreSQL used 16 MiB shared buffers and at most 12 connections.

| Measured storage | Bytes |
| --- | ---: |
| Restored project table including indexes | 65,536 |
| PostgreSQL custom-format dump | 3,124 |
| Closed SQLite queue including media | 552,960 |

The test saved 25 bilingual drafts, revised one, rejected stale updates and a stale deletion, then checked an independent personal draft with the same ID. With writes stopped it took a PostgreSQL dump and copied the closed, checkpointed queue. Deleting an original draft left the recovered copy intact. The restored HTTP service returned matching documents, 25 queued manual reminders and identical PNGs. Cancelling one reminder survived another host restart.

The normal startup path still uses SQLite. This test exercises a private composition of real HTTP handlers. It does not establish production readiness, an online atomic backup across databases, performance under concurrent users, storage of large original files, or total host resource consumption. Keep constrained staging open until those deployment checks can be performed. Never replay restored live jobs without reconciling their receipts.
