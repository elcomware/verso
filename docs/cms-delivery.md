# Articles and CMS handoff

## What works in this build

A publication is a local article with an ordered body, a headline, an excerpt, a destination, a time zone and a publication time. It belongs to the selected account and organisation on the current installation. The private web host is one installation. Signing in to a second device does not copy this queue. Drive draft backups and social profile permissions do not include articles.

Verso can **schedule a manual handoff** and show a request preview for WordPress or Ghost. The previews are local JSON. There is no CMS sign-in, remote upload, network lookup, article publication or newsletter delivery. No credentials should be entered. The operator must check the pasted result in the intended CMS and publish or schedule it there. Do not publish anything during acceptance tests.

1. Select the workspace and open **Planner → Articles**. Choose the CMS and HTTPS site base. Enter a site address such as `https://press.example.org/news/`. For Ghost use its administration domain without the final `/ghost/` path. Leave out logins, query parameters and fragments.
2. Save a working draft. Build the body with paragraphs, headings, quotations, lists, linked buttons and images. Use a public HTTPS URL and descriptive alt text for each image. The URL points to an existing asset. The local article does not host the image. Check ownership and availability before handing it off.
3. Choose a local publication time. Check the zone and UTC offset carefully during a daylight-saving transition. Send the saved revision for review. An authorised approver checks the site, time and content and records their name. This name is a local decision label. No external identity check occurs.
4. Verso shows a due reminder at or after the approved instant. If the application is closed, the reminder is available when reopened. A separately exported calendar reminder is independent and must be updated or removed manually after any schedule change.
5. Copy the rich text or the format your editor supports. Review the headline, excerpt, section order, links, image captions and alt text on the destination. A site's theme and supported blocks determine its final rendering. For a handoff to another person, the transfer bundle contains text and link references. Generated and licensed media originals stay outside the bundle. Review the site address, links, copy and date before sharing the ZIP privately. It includes HTML, Markdown, plain text, a guide and an editable `article.json`. Extract that file and choose **All articles → Import a draft** in the receiving workspace. Check the destination and date before saving the new draft. Importing never transfers approval or confirms delivery.
6. After a person has actually published the article, an authorised operator can record the manual handoff once it is due. An optional HTTPS receipt link must use the same host as the saved destination. A manual confirmation is a local record only. Verso does not fetch the URL or verify the post.

## Approval and storage rules

- Each approved version belongs to one destination and one date. Changing the order of two blocks, editing the site or saving any revision returns the article to draft and clears the approval. A later approval requires a fresh submission. A queued item can be cancelled. A cancelled item can be reopened. A confirmed item keeps its content and cannot be edited, cancelled or deleted.
- The HTTP handler runs against the workspace's SQLite database. It has no credentials and starts no worker. Signed-in routes are authorised by the same workspace bridge used by the planner. Owners and editors can save local drafts with `articles.write`, even during a temporary outage. Signed-in submissions require an active connection to the account service. Only the owner approves in a signed-in workspace. The manual handoff and approval queue remain local to the installation and account. A colleague can use the transfer bundle to submit a fresh draft on their own installation. CMS request previews and confirmations require publishing permission, separate from approval permission. A review link cannot grant access to private article drafts.
- The manual publishing rule applies at submission and approval. A future time also requires scheduled publishing. Pending and approved articles share one article queue quota per workspace, using the plan's queue limit. The social queue is counted separately. The unlocked private preview can run without a plan source.
- A draft may be incomplete. Submission requires a headline, a usable site, at least one complete block, a named time zone and a timestamp. The API accepts an RFC 3339 instant and stores UTC and the original zone. The 15-minute grace period for submitting an immediate handoff follows the existing planner convention. A later human review can approve an overdue handoff. All due counts include only approved entries that have reached the chosen instant.
- Verso limits the full input to 1 MiB, with at most 200 blocks, 16,000 characters in each text block, 300 in a headline, 1,000 in an excerpt (300 for Ghost on submission), 1,000 each for alternative text and caption, and 2,048 bytes per link. A slug can contain lowercase ASCII letters, digits and single interior hyphens. Individual CMS installations can set additional requirements.

## Local route contract

All routes are relative to `/api/articles`. Every mutation uses a revision check inside a database transaction. Each accepted write advances the revision. The client must fetch the latest version on conflict and avoid overwriting pending changes.

| Method and suffix | Result |
| --- | --- |
| GET collection | Summaries without blocks, newest changed first |
| GET `/due` | Count of due approved articles |
| GET `/{id}` | Complete document |
| PUT `/{id}` | Save the full draft with expected revision, using zero for a new ID |
| POST `/{id}/submit` | Move a complete draft to awaiting approval |
| POST `/{id}/approve` | Approve the submitted revision with the approver's name in `by` |
| POST `/{id}/cancel` or `/{id}/reopen` | Cancel a pending or approved handoff, or reopen for editing |
| GET `/{id}/wordpress?revision=N` or `/{id}/ghost?revision=N` | Read an inert sample request for the matching queued version |
| POST `/{id}/confirm` | Record the manual confirmation, optionally with a `receipt` URL |
| DELETE `/{id}?revision=N` | Remove a draft or cancelled item. An opaque ID is retained to prevent stale updates recreating the item |

POST requests contain the expected `revision` and, where applicable, `by` or `receipt`. The server ignores all status, approver and receipt values on PUT. Confirmations and approvals always use the saved content. No route accepts CMS credentials.

## Provider previews

Both previews require the current approved revision and at least two minutes remaining. They use the site's supplied subdirectory. They produce escaped HTML including public image links and do not create remote drafts.

- [WordPress posts](https://developer.wordpress.org/rest-api/reference/posts/) use a sample POST to `/wp-json/wp/v2/posts` with `status` set to `future` and a UTC `date_gmt`. [WordPress core](https://developer.wordpress.org/reference/functions/wp_insert_post/) can publish immediately if the target is under a minute away. The Verso preview leaves an additional minute of margin. A stored preview can become stale. The body escapes literal shortcode brackets. An inline image link does not assign a featured image. That would require a verified [media ID](https://developer.wordpress.org/rest-api/reference/media/) on the destination.
- [Ghost Admin](https://docs.ghost.org/admin-api) uses a sample POST to `/ghost/api/admin/posts/?source=html`. The [HTML import](https://docs.ghost.org/admin-api/posts/creating-a-post) may change formatting when converting to Lexical. The [scheduling fields](https://docs.ghost.org/admin-api/posts/scheduling-a-post) use `status` set to `scheduled` and the future UTC value in `published_at`. The preview supplies no audience, author ID or newsletter option. A future implementation must verify all of these before any transmission.
- For other systems, use the private manual transfer and review the result with that CMS's editor.

A production connector still needs scoped site authorisation, verified account and publication identity, site-specific format checks, media rights, duplicate prevention, remote schedule reconciliation, revocation, cancellation and delivery receipts. A remote schedule and local reminder must never produce two posts. Keep all provider delivery disabled until specifically authorised.

## Offline scheduling checks

The [dispatch code](../internal/adapters/articles/dispatch.go) has only a test transport. It has no registered app route, credentials or background job. Tests simulate authorisation for the chosen account, site and revision. They reserve a single attempt, check the returned identifier and schedule against the approved article, then read the record back. An uncertain response or unverifiable read leaves the attempt on hold, even after restarting the local service. This exercise never marks an article as published or enables automatic delivery. Check the actual destination before any future recovery decision.

## Verification

Run `go test -race -tags server ./internal/adapters/articles` and, after rebuilding the frontend and server, `bash packaging/checks/acceptance.sh articles`. Tests use disposable SQLite profiles, an injected clock and in-process HTTP recorders. Coverage includes a repeated daylight-saving hour, delayed confirmation, stale edits, concurrent approvals, queue capacity, restart, per-database isolation, reserved IDs, deletion and provider preview bodies. These checks do not contact WordPress or Ghost.
