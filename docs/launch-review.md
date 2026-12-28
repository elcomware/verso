# Launch review · EW-075 and EW-090

**Hold public release and all live publishing.** This register records private engineering evidence as of 2026-12-27. Every row below remains on hold. The product owner makes both decisions. No individual operator, authorising account owner or monthly reviewer is recorded.

**Next rule check for every destination and platform is 2027-01-26.** This proposed deadline follows the [access checklist](publishing-readiness.md) dated 2026-12-26. Recheck earlier if permissions, identity, prices, app versions or platform policies change. A named reviewer and recurring assignment are still missing.

## Evidence missing for every publishing destination

| Decision | Current record | Required before reconsideration |
| --- | --- | --- |
| Owner and consent | No approved pilot identity or consent recorded | Record a redacted account reference, workspace owner, operator and dated approval for the exact audience, revision and time |
| Access | No verified live grant | Confirm identity, scope, role, expiry, revocation and the service-specific checks below |
| Cost | No approved spend or cap | Document the tariff, currency, quota, hosting and budget owner. Unconfirmed costs cannot be treated as zero |
| Pilot approval | No authorised live trial | Obtain separate permission for that destination before any external action |
| Receipt | No verified live receipt | Compare the remote author, content, time and service ID with the approved job. Local confirmations and simulations are separate evidence |

## Social destinations

The planner lists 11 destinations. The 4 optional single-image adapters can post publicly if independently configured. Keep credentials and grants unset. A saved handle, Google login, Verso plan or enabled feature never authorises a post. The manual steps below stop at a local export or preview. For an uncertain previous attempt, stop and reconcile it before any manual handoff or retry.

| Destination | Route on hold | Identity and access to verify | Cost to verify | Missing receipt evidence | Manual fallback |
| --- | --- | --- | --- | --- | --- |
| Mastodon | Image adapter on hold | Instance, profile ID, account read and media/status writes | Instance fees and quota | Status ID and author | Check the instance and draft the image with alt text |
| Bluesky | Image adapter on hold | Handle, DID and revocable upload and record creation rights | Hosted quota and fees | Record URI with the right DID | Preview image and caption under the selected handle |
| LinkedIn | Image adapter on hold | Member URN and member write grant, or organisation URN, administrator, organisation write and image ownership | Product access, version and limits | Post URN and matching author | Select member or Page and attach the export in order |
| Instagram | Manual only | Professional ID, publishing rights and explicit temporary hosting consent | Quota and temporary hosting | Album ID, owner and image order | Preview the ordered images in a native draft |
| Facebook | Image adapter on hold | Page ID, content creation role, Page posting, read and list permissions | Page quota and fees | Page post ID and corresponding photo | Check the managed Page before preparing a draft |
| TikTok | Manual only | Creator ID, app eligibility, reviewed upload and posting access | Creator caps and upload cost | Published post ID and audience | Check visibility and interactions in a native preview |
| YouTube | Manual only | Channel ID, authorised uploader and video upload grant | Project quota and storage | Video ID, channel and visibility | Export a video separately and inspect captions locally |
| Pinterest | Manual only | Board ID, section and Pin creation permission | App tier and limits | Pin ID and board | Prepare the artwork and link for the chosen board |
| X | Manual only | User ID, user-context post grant and separate media rights | Credits, media costs and spending cap | Post ID and author | Preview copy, links and attached media in the composer |
| Threads | Manual only | Threads ID and its own profile and publishing grants | Profile limits and fees | Thread ID and profile | Preview under the correct Threads profile |
| WhatsApp Status | Manual only | Authorised number and Status audience. No Status API established | No API tariff established | No verified Status receipt route | Check the native Status audience. Never substitute a message |

LinkedIn member and organisation approvals must be recorded separately. Facebook delivery targets a managed Page only. [LinkedIn ordered images](linkedin-images.md) and [Instagram carousel recovery](instagram-carousel.md) are local rehearsals. Planner attachments currently accept a single JPEG or PNG. Export videos, documents and image sets separately. **Snapchat and Other** are design presets only. They provide no planner route, grant or receipt. Export locally and check the destination yourself.

## Articles and CMS

The same owner, consent, cost and pilot holds apply. Site access, hosting or API charges and media rights need a separate decision per site. [CMS previews](cms-delivery.md) do not send a request. A reminder or manually entered URL cannot verify a remote schedule.

| Destination | Local capability | Missing access and proof | Manual fallback |
| --- | --- | --- | --- |
| WordPress | Request preview | Site, author, media rights and scheduled post ID | Copy the article and select the featured image in the CMS |
| Ghost | Request preview | Site, author, audience, newsletter choice and scheduled post ID | Check imported formatting and audience in Ghost |
| Other CMS | Manual only | Site, publishing role and final URL | Use the article transfer bundle and inspect a draft |

## Release surfaces

Keep private builds undistributed. Paid checkout, store sales and public deployment remain off. Each surface needs its own build ID, verification record, owner decision and rollback check. See [the engineering handover](HANDOVER.md), [native builds](native.md) and [open checks](open-work.md).

| Surface | Decision | Existing evidence or implementation | Outstanding gates |
| --- | --- | --- | --- |
| Linux | Hold | Virtual display checks and bilingual exports | Normal desktop session, offline campaigns, installed upgrade and rollback, accessibility |
| Windows | Hold | Desktop build path | Signed installer, WebView2 window controls, offline restart, upgrade and recovery |
| macOS | Hold | Native and cross-build paths | Signed app on a Mac, window controls, local files, offline restart and rollback |
| Web | Hold | Loopback Google trial, Chromium and Firefox bilingual PNGs, isolated PostgreSQL restore | Safari comparison, multi-user isolation, full host restore and capacity, public hosting approval |
| Android | Hold | Private alpha package checks and simulated phone layouts | Physical phone upgrade, TalkBack, playback, sharing, offline recovery and store entitlements |
| iOS | Hold | Mobile integration code | Signed build, device upgrade, VoiceOver, playback, sharing, offline recovery and store entitlements |

## Next decision

1. Ask the product owner to name a reviewer for monthly checks. Record the actual check date, evidence reference and next date only after review. Keep credentials and private identifiers out of Git.
2. Check the same campaign across all six surfaces, accessibility and recovery first. Verify usage rights and provider access separately. Keep each blocked route manual.
3. No measured adoption or operator failure rates are recorded here. Before changing priorities, collect consented aggregate attempts, completions, failures and recovery outcomes by task, build and surface. Record sample sizes and the observation period. Address data loss and duplicate delivery risks first, then compare failure rates and affected users. Do not infer adoption from test counts.

## Reproduce the engineering check

Run from the repository root. The generator reads local sources only. It checks the planner, configured adapter families, design presets, article destinations, checkout targets and outstanding decisions. It cannot inspect provider consoles, actual server configuration or evidence outside the repository.

```sh
python3 packaging/release/launch-review.py --check
go test -tags server ./internal/adapters/publishing/... ./internal/adapters/articles ./internal/domain/articles ./internal/application/editorial ./internal/infrastructure/database/publishing
```

After a source or policy change, review the evidence in [the generator](../packaging/release/launch-review.py), update its dated decisions, regenerate with `python3 packaging/release/launch-review.py` and review the diff. Regeneration does not renew the deadline or authorise release.
