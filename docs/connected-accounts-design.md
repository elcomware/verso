# Connected accounts and repeat scheduling

**Private proposal for review · 26 December 2026.** No accounts, provider spending, public hosting or live sends are authorised. Use fictional identities, inert buttons and labelled fixtures for screen reviews. Approving a screen has no effect on publishing access.

## What exists

[Settings → Publishing](../frontend/src/pro/Workspace.tsx) opens publishing options and Planner. [Planner](../frontend/src/features/planner/Planner.tsx) supports a one-time job per destination, shared or customised caption, alt text, time and image, explicit automatic consent and optional delivery review. The [local queue](../internal/publishing/core/queue.go) has eleven destinations. Snapchat appears in design and caption tools only. Choosing a design size never selects an account.

Four single-image adapters use operator credentials and time-limited grants. The host currently resolves one identity per adapter. Connected means a current host grant, with further checks at dispatch. All four send publicly. No destination has live clearance. Manual jobs clear the account field. Today even a manual Planner attachment must be one JPEG or PNG, at most 8 MiB, 16 megapixels and 8,192 pixels per edge. PDF, image sets and MP4 can be exported separately. Self-service connection, multiple identities per provider, recurring jobs and rich attachments need new work.

## Proposed screens

1. **Connected accounts.** Link to the same screen from Settings → Publishing and from Planner. Show network, workspace, verified handle and immutable ID, profile or Page, granted permissions, expiry and last check. Distinguish Manual only, Available to connect, Connected, Reconnect required and On hold. Explain any missing capability. A person may administer several Pages. Confirm exactly which Page will post.
2. **Compose and preview.** Select the account and audience per destination. Use a shared draft with English and French overrides. Let the creator inspect each crop, reorder slides, page through a document or play a clip with captions and sound. Show alt text per image, attribution, media rights and any disclosure. Keep generated alternatives local until **Use in post**. Sending a prompt, approving artwork and consenting to publish are separate decisions.
3. **Schedule and approve.** Choose once, daily, selected weekdays or monthly, interval and an end date or count. Show the next dates, zone, UTC offset, destination and review status before saving. Use a calendar on desktop and a date list on narrow screens. Mark manual reminders distinctly. Keep drafts editable when access is unavailable.
4. **Delivery history.** One row per occurrence and account. Show the approved revision, local due time, status, attempt, receipt, verification time, error and next eligible action. Show partial success without resubmitting successful rows. Manual completion records the operator and time separately from provider evidence.

## Destination rules

The limits below describe Studio's current routes and checks for a future pilot. Recheck the provider, version, granted scopes, cost and actual account limits before enabling any route. Apply the strictest limit. See [access checklist](publishing-readiness.md) and [worker behaviour](publishing.md).

| Destination | Current route | Required distinction in the proposed screen |
| --- | --- | --- |
| [Mastodon](https://docs.joinmastodon.org/methods/statuses/) | Single image | Identify instance and user ID. Read instance limits and verify account, media and status permissions. |
| [Bluesky](https://atproto.com/specs/oauth) | Single image | Match handle and DID. Studio caps uploads at 2,000,000 bytes. The current app-password adapter needs a separate AT Protocol OAuth implementation. |
| [LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api) | Single image | Separate member and organisation URNs and permissions. Studio caps alt text at 4,086 code points. Treat documents and organic image sets as separate future routes. |
| [Facebook Pages](https://developers.facebook.com/docs/graph-api/reference/page/photos/) | Single image | Require the exact Page ID, content creation task and Page grant. Exclude personal timelines. |
| [Instagram](https://developers.facebook.com/docs/instagram-platform/content-publishing/) | Manual | For future professional accounts check publishing limits, ordered containers and processing. Require separate consent for any temporary provider-accessible copy and delete it after use or expiry. |
| [TikTok](https://developers.tiktok.com/docs/en/content-sharing-guidelines) | Manual | Direct Post excludes internal team upload utilities. Reassess product eligibility, creator controls and audit before considering public delivery. |
| [YouTube](https://developers.google.com/youtube/data/reference/rest/v3/videos/insert) | Manual | Open video export. A still cannot satisfy a video upload. Confirm channel, visibility, audience and notifications. |
| [Pinterest](https://developers.pinterest.com/docs/work-with-organic-content-and-users/create-boards-and-pins/) | Manual | Show board, optional section and intended Pin. Check board access and Pin write rights. |
| [X](https://docs.x.com/x-api/getting-started/pricing) | Manual | Check user identity, text weighting, media permission and approved spending cap before API use. |
| [Threads](https://developers.facebook.com/docs/threads/posts/) | Manual | Require a distinct Threads profile and publish grant. Check tester or advanced access and remaining quota. |
| [WhatsApp Status](https://faq.whatsapp.com/502161774931737/) | Manual | Confirm number and Status audience in the native app. Never substitute a business message. |

## Implementation boundaries

- **Authorisation.** Introduce a separate owner permission for managing connections. Use the system browser and provider-approved [OAuth flow](https://www.rfc-editor.org/rfc/rfc8252.html) with [current safeguards](https://www.rfc-editor.org/rfc/rfc9700.html). For authorisation code flows use PKCE S256, a registered callback and single-use state bound to provider, workspace and initiating session. Validate returned identity and granted scopes. Keep credentials in protected host storage, outside project files, exports, logs and the editor. On revocation, hold affected jobs immediately, revoke and remove credentials, and require fresh approvals before resuming.
- **Preview accuracy.** Keep editable formatting and generate the exact destination text alongside it. Show unsupported formatting, literal mentions, links, hashtags and line breaks. Label previews approximate. [Writing targets](../frontend/src/postCopy.ts) are editorial suggestions. The current queue caps UTF-8 caption and alt text at 32,000 and 8,000 bytes respectively. Check provider-specific counts separately. Never silently truncate or substitute the first frame.
- **Repeat rules.** Expand a bounded series into independent drafts using local calendar dates and an IANA zone. Resolve missing days and skipped or repeated clock times visibly before approval. Freeze each occurrence, account, audience, UTC instant, creative revision, ordered assets and exact copy. Require individual owner approval and explicit posting consent for every automatic occurrence. Changes create replacement drafts and invalidate affected approvals. Preserve past receipts. Offer edit or cancel for one or all future occurrences.
- **Dispatch.** Use a stable per-occurrence and account identifier to prevent duplicates. Recheck workspace role, network, plan, queue capacity, grant, rights and provider eligibility before upload and send. Respect the [configurable plan matrix](../internal/plans/policy.go). Automatic delivery defaults to Ultimate. The local worker needs an awake online host. Project sync does not move the queue. Keep the 15-minute lateness limit and account cooldowns.
- **Fallback.** Offer local files, ordered media, copy, alt text and reminders when unsupported or definitely refused. For an uncertain send, block retry and handoff until provider reconciliation. An upload ID alone cannot prove publication. Test expiry, disconnect, mixed outcomes, time changes, duplicate prevention and manual receipts with offline fixtures before any separately authorised pilot.
