# Local SQLite restore rehearsal · EW-050

Run `python3 packaging/restore-rehearsal.py` on Linux with a current private `bin/social-studio-server`. The test creates two temporary directories. It supplies no provider credentials, checks for manual-only channels and uses 127.0.0.1 with an automatically assigned port. Each process receives SIGTERM and must exit successfully. The server drains HTTP requests for up to five seconds before closing the local queue and database.

The test writes 25 English and French projects and 25 future manual LinkedIn reminders with PNG media. It takes a consistent snapshot with the SQLite backup API while the source host is running, checks integrity and cancels a reminder only on the original. The second host must return the original revisions, job identifiers, queued states and image bytes. A different cancellation in the restored copy must survive another restart.

## Private Linux x64 run on 27 December 2026

The binary extracted from the local test archive passed all checks. The checked snapshot occupied 622,592 bytes and took 0.003 seconds to create and verify. The figures below are a single synthetic run. Time to readiness includes a successful health request. CPU and peak resident memory cover the server through the last check before shutdown.

| Phase | Ready in | CPU time | Peak resident memory |
| --- | ---: | ---: | ---: |
| Create drafts and jobs | 0.043 s | 0.19 s | 19.9 MiB |
| Recover and compare | 0.039 s | 0.10 s | 18.2 MiB |
| Restart and check cancellation | 0.032 s | 0.03 s | 16.4 MiB |

Go used one scheduler thread for Go code and a soft 128 MiB memory target. These settings do not impose machine limits. PostgreSQL, a constrained staging host, separate large media files and production recovery remain unverified. Never start a restored live delivery queue without first reconciling grants, receipts and any jobs whose outcomes are unknown.
