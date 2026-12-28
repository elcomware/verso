# EW-068 · LinkedIn ordered images

## Offline rehearsal

Run `go test -tags server ./internal/adapters/publishing -run '^TestLinkedInSet' -count=1` from the repository root. The test uses a temporary SQLite workspace, a controlled clock and an in-memory HTTP transport. Only the test supplies the transport required by the image-set adapter. No network, provider account, token or OAuth setup is needed.

The fixture schedules three images for one organisation an hour ahead and restarts the worker on the same private database. It verifies that nothing happens one millisecond before the deadline and that the due job creates one simulated post. The order and alternative text on that post must match the reviewed files. The simulated response contains a provider receipt.

## Checks

- The queue must have a current public revision approval and explicit automatic delivery consent. The delivery approval includes an independent fingerprint covering the job, project and source revision, account, deadline, caption, ordered file bytes, MIME types and alternative text. Changing even the second image requires another review.
- The organisation must have an unexpired administrator grant for its exact identity. The fixture requires `w_organization_social`, `r_organization_social` and Verso's `image-owner` evidence. It rechecks approval, account limits and the queue claim between requests.
- Verso accepts 2–20 fully decodable JPEG or PNG images. Each file is limited to 8 MiB, 8,192 pixels per side and 16 million pixels. The rehearsal caps the whole set at 32 MiB. An account can impose lower limits. Each alternative text must be valid UTF-8 within both 4,086 characters and 8,000 bytes.
- Each registration must return a distinct image identifier and upload destination. Every image must report the same owner, its registered identifier and `AVAILABLE` within three fixture reads. Any failure stops the post.
- SQLite saves all source pages, the delivery and the requested review atomically. The worker reloads the ordered pages after restart and verifies them against the approved proof. Attempt evidence records both the approval hashes and ordered provider image identifiers before the simulated post. A missing receipt puts the job on hold. Reconciliation reads the supplied receipt without reposting. It checks the author, identifier, public published state, time within two minutes of the attempt, caption and exact image order. It rejects reported edits, unexpected image tags and conflicting alternative text. A read may omit alternative text.

## Remaining work

EW-068 uses the ordered-images option. The tests cover a changed schedule, damaged or missing pages, mismatched cover, withdrawn approval, revoked authority and recovery of an uncertain attempt after a second restart. A single-image worker refuses an ordered set. Removing the set proof invalidates the approval fingerprint. A cancelled or unverified attempt cannot silently trigger another write.

The fixture is deliberately isolated. There is no automatic set control in the customer interface. A future live trial needs an approved organisation, full-set preview and authorisation for that exact trial. PDF posting, personal profiles and sponsored posts are outside this test.

The request shapes follow Microsoft's [MultiImage Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/multiimage-post-api) and [Images API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api). Verso's media limits above apply to this fixture.
