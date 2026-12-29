# EW-071 · Recovery of scheduled Instagram carousels

Instagram is still a **manual handoff** in the app. These developer checks run the [existing rehearsal](instagram-rehearsal.md) against a disposable SQLite database. They use plain generated JPEGs and simulated provider responses. The queue has no HTTP route, real publisher registration or connection to Verso's live delivery tables.

## Local scheduling

1. Approve a complete ordered set for one workspace, Instagram professional profile, revision, caption, disclosure decision and time. The queue checks the existing JPEG and eligibility rules. It stores the manifest, review and consent times and one local copy of each approved slide. It never saves a token, an upload URL or a reusable authorisation.
2. A worker can request due IDs for one workspace. The first check is ten minutes before the target time. Each step rechecks the current permission, plan, account, quota and review evidence. Reopening SQLite retains the next poll and the original expiry. It cannot extend the access window.
3. A fixture can read an approved JPEG only while its own slide is processing and its grant is active. Reads check the content digest. When a slide finishes, the transaction deletes its staged row. Expiry denies reads even while the worker is stopped. Processing the expired job removes the remaining rows. Revocation, cancellation, corrupt media and processing failures also clear staging. Row deletion is operational cleanup, with no claim of secure disk erasure.
4. Once all slides and the carousel are ready, submission waits for the scheduled instant. Competing workers cannot complete two attempts. The first transaction records a single uncertain attempt and any returned candidate ID. A second transaction checks the independent lookup against that ID, owner, post type, caption, original attempt time and ordered image digests. A receipt already used for the same account cannot confirm a second job.
5. If lookup or its database write fails, reopen the database and verify the original attempt. The job stays out of the send queue. Changing the job ID or scheduled time cannot bypass the hold on the same images and caption. Successful review records the receipt without another submission.

## Repeat the checks

Run from the repository root. No provider or account configuration is needed.

```sh
go test -race -tags server -run 'Instagram|UnsupportedRoutesAndUnsafeRetries' ./internal/adapters/publishing/...
go test -tags server ./internal/adapters/publishing/...
go vet ./internal/adapters/publishing/...
```

The SQLite tests close and reopen the database between stages, race two workers, interrupt the receipt transaction and try conflicting receipts. They also exercise withdrawal, expiry, revoked grants, foreign workspaces, early reads, partial cleanup and media corruption.

## Remaining acceptance work

Release requires approved Instagram access, real account and quota evidence, explicit consent for temporary provider-accessible hosting, independent verification of cleanup at the host, and an authorised scheduled trial on a representative device. A provider may transform images or report time differently. A production receipt verifier must use the provider's actual identifiers and response fields. Keep automatic delivery disabled.
