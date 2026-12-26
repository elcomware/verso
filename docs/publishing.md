# Publishing in 1.0.0-alpha.4

Use the planner to send a single image with a caption and alt text now or at a specified time. The host keeps an immutable copy of the approved media and text for each destination. Changing a project or deleting a draft leaves its deliveries intact. To change a queued delivery, cancel it and approve a replacement.

**Live delivery remains unverified.** The integration tests use local HTTPS fixtures. No posts were sent to live accounts. Validate each service separately with an authorised test account and a harmless public post before relying on it.

When licensing is configured, Go verifies Pro access before accepting an automatic job and again before dispatch. A due job without verified access is marked failed and needs fresh approval. Renewal never triggers a delayed send. Manual scheduling and cancellation remain available. The unconfigured private preview has complimentary access.

## Choose the host

Keep the app or Go server that accepted the job running, awake and online. Closing a browser tab is fine if its Go server stays running. Closing the native app, sleeping a computer, or suspending a mobile process can delay or prevent delivery. For unattended posting, use a continuously running Go server. The alpha server binds to loopback for a single trusted user. Keep it private. Do not expose the HTTP API to an untrusted network or share it among users.

Each installation has its own SQLite queue. There is no cross-device synchronisation. Access to the local API permits posting as a configured account. Protect access to the machine and database. The database holds the approved media, text, authorisation time, display account, schedule, status and receipt. Cancelled items retain their snapshot. Account secrets are supplied separately.

## Configure automatic accounts

All connectors are optional. The default is manual handoff. Supply these environment variables to the **Go process** via a private launch configuration or service secret manager. Keep them out of the repository, frontend, packaged application, command history and logs. Restart the process after changing credentials.

| Variable | Value |
| --- | --- |
| `STUDIO_MASTODON_URL` | HTTPS origin of your instance, such as `https://social.example.org` |
| `STUDIO_MASTODON_USER` | Local username on that instance, such as `studio` |
| `STUDIO_MASTODON_TOKEN` | User access token for account verification, media uploads and posting. Request `read:accounts`, `write:media` and `write:statuses`. |
| `STUDIO_BLUESKY_HANDLE` | Handle on Bluesky's hosted service, such as `studio.bsky.social` |
| `STUDIO_BLUESKY_APP_PASSWORD` | A dedicated, revocable Bluesky app password. Keep the primary password private. |
| `STUDIO_LINKEDIN_AUTHOR` | The exact author URN for one personal profile (`urn:li:person:MEMBER_ID`) or company page (`urn:li:organization:123456`). |
| `STUDIO_LINKEDIN_TOKEN` | A LinkedIn OAuth 2.0 member access token issued to an approved application for this author. |
| `STUDIO_LINKEDIN_VERSION` | Optional supported monthly API version in `YYYYMM` format. The default is `202611`. |
| `STUDIO_FACEBOOK_PAGE_ID` | The numeric ID of the authorised Facebook Page. |
| `STUDIO_FACEBOOK_PAGE_TOKEN` | The Page access token issued for that Page through the operator's approved Meta app. |
| `STUDIO_FACEBOOK_VERSION` | Optional supported Graph API version. Defaults to `v27.0`. |

The channels endpoint reports configuration. The worker verifies the Mastodon username or Bluesky handle with the provider at delivery time. For LinkedIn, the Images API checks the token against the requested owner and the Posts API checks the selected author. A missing credential or account mismatch prevents delivery. Disable an account by cancelling pending jobs, revoking its credential, removing its environment configuration and restarting. Recheck the queue before changing operators or restoring a backup. Restoring an older database can restore authorisations for posts that have already gone out.

### LinkedIn pilot

Configure one author per host. Verify the full URN in the planner before enabling automatic posting. A personal profile requires `w_member_social` and a matching member ID. A company page requires `w_organization_social`, approved API access and an eligible page role. Use an authorised page administrator who can both upload images and publish organic posts. A successful token grant alone does not establish these permissions. The operator obtains and renews OAuth tokens separately. The app does not handle sign-in, token refresh or version migration.

The worker registers the approved owner, uploads one JPEG or PNG to LinkedIn over HTTPS, then creates a public feed post with plain text and optional alt text. Treat mentions and hashtags as literal text. The pilot accepts up to 4,086 characters of LinkedIn alt text. For company pages it checks image ownership and waits for availability. Personal write-only tokens cannot query image status. After a short wait the worker attempts the post once. If LinkedIn rejects a still-processing image, review the account before scheduling a replacement. A successful upload alone is never marked published. An HTTP 201 response with a valid post URN is required.

Check [API version support](https://learn.microsoft.com/en-us/linkedin/marketing/versioning), [image upload permissions](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api) and [post creation](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api) before a live pilot. The LinkedIn adapter has only been exercised with simulated responses.

### Facebook Pages pilot

Configure one managed Facebook Page per host. Confirm the numeric Page ID shown in the planner before opting into automatic posting. The operator obtains and renews a Page access token via Facebook Login. Check [Meta’s Pages API prerequisites](https://developers.facebook.com/documentation/pages-api/posts) for the current permissions, Page tasks and approval requirements, including `pages_manage_posts` and `pages_read_engagement`. Personal profiles, groups and Instagram accounts are outside this connector.

The Go worker checks that the Page token resolves to the approved Page ID and exposes a Page category. If that check fails, the worker sends no image. At the scheduled time, it sends one JPEG or PNG, its caption and any alt text directly to the Page photos endpoint. The host handles timekeeping. The adapter requires both a photo ID and a matching Page post ID to report publication. For a missing or unexpected receipt, check the Page before scheduling another attempt. The integration tests use simulated responses. Verify permissions, image, caption, alt text and receipt on an authorised test Page before relying on this pilot.

## Moving a scheduled post

Select the time zone, image, caption and delivery mode for each destination. Each saved time has an IANA zone such as Africa/Lome, a local wall time and a UTC instant. Existing jobs use UTC. A due badge counts outstanding manual handoffs while the editor is running. Download their image and text separately. A receipt time records when the host received a provider response.

Move a queued delivery or retry a failed one by reviewing the snapshot and authorising a replacement. A single transaction retires the old job and creates a new one. If creation fails the original job is left intact. Successful and uncertain results cannot be retried through this action. A restored subscription does not automatically send a job that already failed.

## Approve and track a delivery

1. Review the image, caption, alt text and local time. Set an accurate system clock and timezone.
2. Select each destination. Explicitly confirm **public posting** for each configured account you want to post automatically. Selecting a destination alone queues a manual handoff. Approval of creative content never grants automatic publishing permission.
3. Submit once. Open the queue and check each destination separately. A successful submission records the job. A provider receipt confirms a remote post.
4. For manual destinations, download the prepared image and text. Complete any format conversion and posting in the destination app. Choose the manual confirmation only after posting. The queue records your declaration separately from any provider receipt.

Mastodon, Bluesky, LinkedIn and Facebook Pages support automatic single-image posting in this alpha. Instagram, TikTok, YouTube, Pinterest, X, Threads and WhatsApp Status currently use manual handoff. Direct Instagram publishing is planned, subject to permissions, account eligibility and provider approval. Automatic video and carousel delivery are outside this alpha.

| Status | Meaning and next action |
| --- | --- |
| `queued` | Waiting for its time or worker. Can be cancelled. |
| `confirmed` | You reported completing manual delivery. The provider has not verified this. |
| `manual` | Ready to download and post by hand. Can be cancelled. |
| `sending` | A worker claimed the item. Cancellation is no longer available. |
| `published` | The provider returned a Mastodon status ID, Bluesky record URI, LinkedIn post URN or Facebook Page post ID. |
| `failed` | Review the error, account, timing or service limits before approving a replacement. |
| `unknown` | The post may exist. Check the destination before taking any further action. |
| `cancelled` | The queue will take no further action. This cannot remove a remote post. |

The worker checks every second. Manual handoffs stay available after their due time. After downtime the worker can still send an approved automatic post up to 15 minutes late. Older jobs fail for review. If interrupted mid-send, a claim becomes unconfirmed after two minutes. Ambiguous outcomes and errors are never automatically resubmitted. A fresh authorisation and delivery ID are required for a replacement.

## Local API

| Endpoint | Behaviour |
| --- | --- |
| `GET /api/deliveries/due` | Number of manual handoffs due. |
| `POST /api/deliveries/{id}/confirm` | Record a user declaration with `posted=true`. Sets confirmedAt only. |
| `POST /api/deliveries/{id}/replace` | New ID, scheduledAt, localTime, timeZone, same mode and account. Records replacedBy on the old job. |
| `GET /api/channels` | Lists IDs, display names, configuration flags and public account names. |
| `POST /api/deliveries` | Accepts one JSON snapshot per destination. Returns the initial delivery state. |
| `GET /api/deliveries` | Lists deliveries, text, UTC timestamps, status, errors and receipts. |
| `GET /api/deliveries/{id}/media` | Returns the approved data URL in `image`. |
| `DELETE /api/deliveries/{id}` | Cancels a queued item or a due manual handoff. |

Send `Content-Type: application/json`. Use a unique `id` of 1–80 ASCII letters, digits, hyphens or underscores. Include `channel`, `project` (up to 400 UTF-8 bytes), `caption` (32,000 bytes), `alt` (8,000 bytes), `image` (base64 PNG or JPEG data URL) and `scheduledAt` (RFC 3339 with timezone, empty for immediate delivery). The alpha accepts up to 8 MiB, 16 megapixels and 8,192 pixels per side. Automatic Bluesky images must be at most 2,000,000 bytes. Provider-specific limits may be lower.

Use `auto: false` for manual delivery. For automatic posting, the explicit authorisation is `auto: true` together with the exact `account` returned for that destination. Store one delivery ID per user action and destination. A duplicate ID returns HTTP 409. If a request times out, inspect the queue before retrying. Error responses contain an `error` field.

## Verification

Run `go test -tags server ./internal/publishing/...`. The suite covers approval checks, exact media and text, SQLite restart, simultaneous claims, cancellation, missed times, provider receipts, rate limits and unconfirmed requests. For a live acceptance test, record the approved destination, scheduled UTC time, observed posting time and matching provider receipt. Never record app passwords or tokens.

Provider references include [Mastodon accounts](https://docs.joinmastodon.org/methods/accounts/), [media](https://docs.joinmastodon.org/methods/media/), [statuses](https://docs.joinmastodon.org/methods/statuses/) and [Bluesky posts](https://docs.bsky.app/docs/advanced-guides/posts).
