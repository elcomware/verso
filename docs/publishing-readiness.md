# Publishing access checklist

**EW-060 · 26 December 2026 · Private testing only**

**No destination is cleared for a live pilot.** No test-account owner, provider grant, spending authority or live receipt has been recorded for any route below. Account descriptions are the identities the pilot would need. They are not provisioned accounts. This review used public documentation and local fixtures. It submitted no applications, connected no accounts and published nothing.

The planner lists eleven destinations. Four have optional single-image adapters. The other seven prepare a manual handoff. Keep credentials unset during private testing. A Studio plan, a connected badge or a simulated receipt does not establish provider approval.

## Before enabling one destination

- [ ] **Identify the publisher.** Record the legal organisation or individual, the public handle and immutable account or Page ID, the operator, the approving owner and the date their permission expires. A person administering a company Page needs separate authorisation to publish as the company.
- [ ] **Verify the service.** Match the app, API version, access tier, account roles, granted scopes, expiry and revocation path against the applicable route below. Recheck the linked provider references and actual console limits on the pilot date. Record review or business verification requirements. Leave the route off if a required grant is missing.
- [ ] **Approve cost.** Log the actual tariff, currency, cap and budget owner. A manual export makes no provider API calls. Local fixtures incur no provider charges. Where the references give quotas without a price, mark the provider fee **unconfirmed** until checked for the specific account. Allow separately for hosting, storage, bandwidth and any instance or account fees. No advertising or subscription spend is authorised.
- [ ] **Isolate the worker.** Use one trusted, awake Go host and one queue per pilot. Project sync does not move scheduled jobs. In shared-account mode only the configured [publisher account](account-host.md) may access installation credentials. Keep other profiles manual. Verify workspace isolation before any team rollout. Keep secrets outside Studio projects, builds, screenshots and the repository.
- [ ] **Approve each send.** Check the account, exact creative, rights to publish the media, caption, alt text, audience, local time, IANA zone and UTC time. Automatic posts require explicit account consent and, with licensing enabled, verified Ultimate access or its legacy equivalent at scheduling and dispatch. Use a harmless original image. The four adapters are designed for public posting and offer no private test switch.
- [ ] **Prove the outcome.** Only after separate pilot approval, compare the remote author, content and publish time with the approved snapshot and store the provider receipt. A manual confirmation records the operator's declaration. For a timeout or unknown status, stop and inspect the provider before any new job or manual post. Record the finding. For throttling, observe the provider's reset time and require fresh approval. The private host supports [operator-initiated receipt checks and account cooldowns](publishing.md#checking-an-uncertain-post). It never replays an uncertain post automatically.
- [ ] **Close the pilot.** Cancel outstanding jobs, revoke the test grant, remove the configuration and verify the connection is gone after restart. Record the outcome, reviewer and next review date. Recheck on any role, grant, plan, API version or pricing change.

## Optional automatic routes

Studio currently submits one JPEG or PNG per destination, up to 8 MiB, 16 megapixels and 8,192 pixels on either side. Apply the lower of Studio and provider limits. Scheduled video, carousels and PDF posts require a separate implementation. Consult the [configuration guide](publishing.md) for environment variables and the [queue rules](../internal/publishing/core/queue.go) for the current dispatch checks.

### Mastodon

- **Identity and test.** Choose an approved individual or organisation account on a named HTTPS instance. Check its [registration rules](https://docs.joinmastodon.org/user/signup/) and automation policy. Use a dedicated test user on a controlled instance. Match the exact local username and host before any upload.
- **Grant and evidence.** Use a user token with [`read:accounts`](https://docs.joinmastodon.org/methods/accounts/#verify_credentials), [`write:media`](https://docs.joinmastodon.org/methods/media/) and [`write:statuses`](https://docs.joinmastodon.org/methods/statuses/#create). Check the uploaded image finishes processing and retain the returned status ID. The adapter sends the delivery ID as an idempotency key. Mastodon documents retention of up to one hour.
- **Budget and quota.** Confirm the instance's fees or self-hosting cost. [Default rate limits](https://docs.joinmastodon.org/api/rate-limits/) include 300 calls per five minutes per account and per IP. Check the instance's actual response headers and media limits for the v2 upload path.

### Bluesky

- **Identity and test.** Use a dedicated authorised individual or brand profile hosted by Bluesky. Record both handle and DID. The adapter uses the hosted entry point and checks the handle at login. A custom personal data server needs separate validation.
- **Grant and evidence.** Use a revocable [app password](https://bsky.network/docs/bluesky-api/) for that profile. The pilot creates a session, uploads the image and creates a feed record. Match the resulting record URI to the expected DID. Keep the first test image below 1,000,000 bytes because the [post guide](https://bsky.network/docs/about-bluesky-content/posts/) gives different limits in its example and prose. Studio rejects automatic images above 2,000,000 bytes.
- **Budget and quota.** Provider fee unconfirmed. The worker opens a session per delivery, so check the [hosted session limits](https://bsky.network/docs/rate-limits/) first. The published limits are 30 sessions per five minutes and 300 per day per account. Record creation also consumes three points against 5,000 hourly and 35,000 daily points shared with other writes.

### LinkedIn

- **Personal test.** Use an actual consenting member's own profile, matching person URN and OAuth member token with [`w_member_social`](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin). Verify the app can use the versioned Images and Posts endpoints. A write-only grant cannot retrieve versioned image status. Check the resulting post on the member profile.
- **Company test.** Use a separately authorised organisation Page and its organisation URN. Require [Community Management access](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview), a member token with `w_organization_social` and an administrator eligible for both [image ownership](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api) and [organic posting](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api). Confirm image availability and the returned post URN. Check the [supported monthly version](https://learn.microsoft.com/en-us/linkedin/marketing/versioning) before either pilot.
- **Budget and quota.** Provider fee unconfirmed for both identities. Community Management [development access](https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access) lists 500 calls per app and 100 per member in 24 hours. Check [endpoint limits](https://learn.microsoft.com/en-us/linkedin/shared/api-guide/concepts/rate-limits) in Developer Portal Analytics for the actual product. Uploads and status checks also use requests. Verify production access separately.

### Facebook Pages

- **Identity and test.** Use a dedicated managed Page with its owner's consent. A personal profile can administer the Page but cannot be the post destination. Check the numeric Page ID, the operator's `CREATE_CONTENT` task and the app role on the test Page.
- **Grant and evidence.** For [Page photo creation](https://developers.facebook.com/docs/graph-api/reference/page/photos/) verify a Page access token with `pages_manage_posts`, `pages_read_engagement` and `pages_show_list`. Confirm the token resolves to the expected Page, then verify the photo ID and Page-prefixed post ID. For use beyond app roles check [Advanced Access, App Review and business verification](https://developers.facebook.com/docs/graph-api/overview/access-levels/).
- **Budget and quota.** Provider fee unconfirmed. Page tokens use Meta's [business use case limits](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/). Inspect current usage and reset information for this Page. Avoid promising a fixed posting allowance.

## Manual handoff routes

These routes require a person with native posting rights to select the destination and finish in the service. Studio requests no API permissions for them. The API requirements and costs below describe a possible later integration. They do not grant access now. Use an unpublished native preview or draft where supported. Stop before posting unless the exact audience and send have been approved.

| Destination | Identity and proposed test setup | Future access, cost and limits |
| --- | --- | --- |
| Instagram | An individual can check a native draft. For API evaluation use an app-role tester with a Business or Creator account. Record the professional account ID. | [Instagram Login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/) avoids a linked Facebook Page. Check `instagram_business_basic` and `instagram_business_content_publish`, plus Advanced Access for external users. Provider fee unconfirmed. Check [publishing usage](https://developers.facebook.com/docs/instagram-platform/content-publishing/) through `content_publishing_limit` before scheduling. The guide shows inconsistent numeric caps. Validate carousel order and temporary media access separately. |
| TikTok | Use the intended creator or brand profile for a native draft. For API evaluation choose an authorised private tester profile. Check creator eligibility, audience and interaction choices before each post. | [Direct Post](https://developers.tiktok.com/doc/content-posting-api-get-started/) requires the product, `video.publish` and the user's grant. Photos need a verified URL source. Provider fee unconfirmed. [Unaudited clients](https://developers.tiktok.com/doc/content-sharing-guidelines/) are limited to private posts and five users per 24 hours. Creator caps vary. Public use needs audit. |
| YouTube | Select the correct [personal or brand channel](https://support.google.com/youtube/answer/4642409) and an authorised uploader. Test an exported video on a dedicated channel. Explicitly choose private visibility and turn off subscriber notifications before any authorised upload. A still-image handoff alone is insufficient. | [Video upload](https://developers.google.com/youtube/data/reference/rest/v3/videos/insert) needs an enabled project and OAuth `https://www.googleapis.com/auth/youtube.upload`. Provider fee unconfirmed. The [quota table](https://developers.google.com/youtube/data/determine_quota_cost) lists 100 upload calls per project per day by default. Check the project console and [audit requirements](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits) for increases. |
| Pinterest | Confirm a tester's publishing rights on the chosen personal or company board. A [business account](https://developers.pinterest.com/docs/getting-started/connect-app/) administers the API app. Use [Trial access](https://developers.pinterest.com/docs/key-concepts/access-tiers/) and creator-only sandbox Pins for initial work. | Verify [OAuth grants](https://developers.pinterest.com/docs/work-with-organic-content-and-users/create-boards-and-pins/) for `pins:write`, board selection and any reads. Request board write access only for board changes. Provider fee unconfirmed. Trial [limits](https://developers.pinterest.com/docs/reference/rate-limits/) include 1,000 total calls and 300 organic writes daily. Check Standard access before external use. |
| X | Choose an authorised individual or company handle. Check the exact user ID in a native draft. No API credits have been approved. | [User-context OAuth](https://docs.x.com/fundamentals/authentication/guides/v2-authentication-mapping) for post creation uses `tweet.read`, `tweet.write` and `users.read`. Verify [media upload](https://docs.x.com/x-api/media/upload-media) permissions separately. [Usage pricing](https://docs.x.com/x-api/getting-started/pricing) lists USD 0.015 for ordinary creation and USD 0.200 with a URL. Check media, read and other charges before approving a cap. [Post limits](https://docs.x.com/x-api/fundamentals/rate-limits) include 100 per user per 15 minutes and 10,000 per app per 24 hours. |
| Threads | Use an authorised personal or brand Threads profile added as a tester to the correct Meta app. Verify the Threads ID separately from Instagram. | [Publishing](https://developers.facebook.com/docs/threads/posts/) requires `threads_basic` and `threads_content_publish`. External profiles require approved Advanced Access. Provider fee unconfirmed. Check `threads_publishing_limit` against the [rolling cap](https://developers.facebook.com/docs/threads/overview/) of 250 API posts per profile per 24 hours. |
| WhatsApp Status | Use an authorised personal or business number. Check the [Status audience](https://faq.whatsapp.com/502161774931737/) before composing. Use only consenting test contacts and review the [native Status preview](https://faq.whatsapp.com/643144237275579/). | Manual only. No Status publishing grant, API fee or quota has been established. The [Business messaging API](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) addresses a different operation. Do not substitute customer messages for a Status update. |

## Evidence for a future decision

Keep a private record per service and identity. Duplicate the record for personal and company publishing. Store references to approval records rather than tokens, passwords or personal contact details.

| Record | Required evidence |
| --- | --- |
| Access | Service, account type, redacted account identifier, operator, owner approval, app and version, scope and role checks, grant expiry |
| Budget | Price source and check date, cap and currency, billing owner, quota and reset time, hosting cost |
| Trial | Authorised audience, device and build, approved revision, delivery ID, approved UTC instant and time zone, observed time |
| Result | Fixture, native preview, manual confirmation or provider receipt, remote identity match, unresolved issues, revocation check |
| Decision | Keep manual or approve the named route, reviewer, decision date and next review |

Offline verification uses `go test -count=1 -tags server ./internal/publishing/...`. [Scheduled fixture tests](../internal/publishing/schedule_test.go) cover all four adapters with no live accounts. [Provider tests](../internal/publishing/publishing_test.go) and the [LinkedIn](../internal/publishing/linkedin_test.go) and [Facebook](../internal/publishing/facebook_test.go) cases check receipts and failures. [Reliability tests](../internal/publishing/reliability_test.go) cover local cooldowns, review after timeouts and duplicate prevention under EW-069. Provider access, automated eligibility checks, account connection, native device acceptance and live approval remain separate work under EW-066, EW-067, EW-070, EW-073 and EW-075.

## Scheduled receipt rehearsal · 26 December 2026

Run `go test -race -tags server ./internal/publishing -run TestScheduledTeamReceipt -count=1`. The test starts each route independently with a disposable queue, test clock and an in-process HTTP transport. The transport cannot reach the network.

| Fixture | What was verified | Remaining approval |
| --- | --- | --- |
| LinkedIn organisation | Approved revision, account, role, media and scheduled time, then a simulated post receipt and a separate lost-response case. | No authorised organisation or provider receipt. |
| Facebook Page | Matching Page and content role, exact PNG, caption and consent, then a simulated Page receipt and a photo-only response. | No authorised Page or provider receipt. |

Both routes held an ambiguous write for an independent read. A mismatched read left it unresolved. A matching read recorded the receipt without a second upload. The numeric IDs in the test are fictitious and cannot be used for account configuration.
