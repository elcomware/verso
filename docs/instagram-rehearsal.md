# EW-071 · Instagram carousel rehearsal

**Status · Local rehearsal only.** Instagram remains a manual handoff in Verso. The rehearsal is an isolated in-memory state machine exercised by Go tests. It neither registers a publisher nor exposes an API. No live accounts, credentials, public files, remote calls, real receipts or scheduling workers are involved.

## What is covered

1. Freeze the workspace, job, saved project revision, destination, scheduled instant, caption, AI disclosure and ordered page IDs, alt text and image digests. Reordering the set or editing one slide changes the approval fingerprint.
2. Check simulated Business or Creator eligibility, matching account and subject, plan, current workspace authority, grant expiry, publishing permissions, current quota, named approval and separate permission for temporary media access. Recheck each time the simulated clock advances.
3. Validate two to twenty plain rendered JPEGs. The rehearsal decodes each file, applies an 8,000,000-byte upper bound and any lower fixture limits, accepts widths of 320–1440 pixels and aspect ratios from 4:5 through 1.91:1. Matching aspect ratios avoid a silent crop. It rejects extended formats and nonstandard metadata conservatively. Caption and per-slide alt text limits count Unicode characters. Hashtag and mention limits conservatively count literal markers.
4. At most ten minutes before the target time, model temporary access with one short-lived in-memory digest per slide. Check child readiness, then carousel readiness, at most once per minute for five minutes per stage. Release each simulated permission on completion. Revoke outstanding permissions on cancellation, withdrawal, timeout or failure. Even without another clock tick, expired permissions fail the access check.
5. Wait until the scheduled instant. The fixture uses Verso’s existing late limit and allows a single simulated attempt. Check an independent fixture lookup against the post ID, owner, carousel type, caption, timestamp and slide order. Missing or conflicting evidence stays uncertain and cannot trigger a second attempt.

The ten-minute preparation window, matching aspect ratios, synthetic digest lookup and exact fixture timestamps are Verso rehearsal choices. They are not guarantees about the remote service. The rehearsal models the AI disclosure on the parent only.

## Verification and remaining work

Run from the repository root.

```sh
go test -race -run 'Instagram|UnsupportedRoutesAndUnsafeRetries' ./internal/adapters/publishing
go vet ./internal/adapters/publishing/...
go test ./internal/adapters/publishing/...
```

The tests cover preflight refusal, approval changes, early and late execution, an interrupted clock, cancellation, revocation during processing and before the scheduled attempt, processing failures, expiry, incomplete receipts, mismatched identity or media, duplicate prevention and cleanup. They also check that unsupported automatic routes stay disabled.

EW-071 remains incomplete. Future work requires approved provider access, independently verified account and quota checks, deliberate short-lived asset hosting and cleanup, persisted approval and queue recovery for multi-image sets, verified provider-side reconciliation and authorised device testing. A local digest cannot prove equality with a recompressed remote image. No paid account, public delivery or real posting is enabled by this work.

## Provider references

- Meta’s [Content Publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing) covers the Instagram Login permissions, public retrieval requirement, carousel creation, processing status and rate-limit checks. Use current account-specific quota evidence before a future integration.
- The [IG User media reference](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) specifies image formats and dimensions, carousel children, caption and alt text limits.
- The [Instagram media reference](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media) describes media IDs, album type, owner and timestamp.

See [scheduled carousel recovery](instagram-carousel.md) for the SQLite rehearsal, staged-file cleanup and receipt checks across restarts.
