# EW-068 · LinkedIn ordered images

## Offline rehearsal

Run `go test -tags server ./internal/publishing -run '^TestLinkedInSet' -count=1` from the repository root. The test uses a temporary SQLite workspace, a controlled clock and an in-memory HTTP transport. Only the test supplies the transport required by the image-set adapter. No network, provider account, token or OAuth setup is needed.

The fixture schedules three images for one organisation an hour ahead. It verifies that nothing happens one millisecond before the deadline and that the due job creates one simulated post. The order and alternative text on that post must match the reviewed files. The simulated response contains a provider receipt.

## Checks

- The queue must have a current public revision approval and explicit automatic delivery consent. The fixture separately approves a fingerprint covering the job, project and source revision, account, deadline, caption, ordered file bytes, MIME types and alternative text. Changing even the second image requires another review.
- The organisation must have an unexpired administrator grant for its exact identity. The fixture requires `w_organization_social`, `r_organization_social` and Studio's `image-owner` evidence. It rechecks approval, account limits and the queue claim between requests.
- Studio accepts 2–20 fully decodable JPEG or PNG images. Each file is limited to 8 MiB, 8,192 pixels per side and 16 million pixels. The rehearsal caps the whole set at 32 MiB. An account can impose lower limits. Each alternative text must be valid UTF-8 within both 4,086 characters and 8,000 bytes.
- Each registration must return a distinct image identifier and upload destination. Every image must report the same owner, its registered identifier and `AVAILABLE` within three fixture reads. Any failure stops the post.
- SQLite records the approval hashes and ordered provider image identifiers before the simulated post. A missing receipt puts the job on hold. Reconciliation reads the supplied receipt without reposting. It checks the author, identifier, public published state, time within two minutes of the attempt, caption and exact image order. It rejects reported edits, unexpected image tags and conflicting alternative text. A read may omit alternative text.

## Remaining work

The shared queue persists the cover image and its usual approval. The remaining files and separate approval are held in the test process. A customer workflow still needs durable set storage, full preview and approval, restart recovery and a separate authorised trial. PDF delivery, personal profiles and sponsored posts are outside this rehearsal. There is no new customer publishing control.

The request shapes follow Microsoft's [MultiImage Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/multiimage-post-api) and [Images API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api). Studio's media limits above apply to this fixture.
