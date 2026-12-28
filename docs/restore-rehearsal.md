# Local SQLite restore rehearsal · EW-050

Run `python3 packaging/checks/restore-rehearsal.py` on Linux with a current private `bin/verso-server`. The test creates two temporary directories. It supplies no provider credentials, checks for manual-only channels and uses 127.0.0.1 with an automatically assigned port. Each process receives SIGTERM and must exit successfully. The server drains HTTP requests for up to five seconds before closing the local queue and database.

The test writes 25 English and French projects and 25 future manual LinkedIn reminders with PNG media. It takes a consistent snapshot with the SQLite backup API while the source host is running, checks integrity and cancels a reminder only on the original. The second host must return the original revisions, job identifiers, queued states and image bytes. A different cancellation in the restored copy must survive another restart.


This check covers isolated SQLite recovery. Test [PostgreSQL](postgres-rehearsal.md), external media and constrained hosts separately.
