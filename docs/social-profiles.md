# Connected accounts and repeating posts

Private development checkpoint for [the proposed screens](connected-accounts-design.md). Live social delivery remains disabled in the test environment. This change does not authorise a pilot or register any provider.

## Using the planner

1. Open Connected accounts from the planner. Choose a network, then add a public display name and handle or destination ID. Owners can save multiple destinations for one network. Repeat for other client workspaces separately. The same handle can belong to independent workspaces. Saved destinations are local reminders. Never enter login details.
2. Select each destination separately. A network without a selected profile creates a generic reminder. Verify the destination and the active account in the social app before manual posting. Custom captions, alt text and replacement images remain independent per destination.
3. Use the formatting toolbar on shared copy. Manual jobs retain the supported text styles and offer a formatted copy action when due. The receiving app decides which styles survive paste. Plain captions remain available. Automatic and customised captions use the plain text shown in the preview.
4. Schedule once, daily, weekly on chosen weekdays or monthly. The default is the organisation time zone where available, otherwise the device zone. Check the displayed dates and UTC offsets. Studio asks which occurrence of a repeated local hour to use. It rejects nonexistent times or missing days. The device must understand the chosen time zone.
5. Repeating schedules require 2–31 posts per destination, an interval of 1–12 periods and a separate approval for each occurrence. Series admission is atomic per destination and respects the active plan. If one destination fails, check the queue before retrying. A changed source invalidates pending approvals.
6. In Queue, cancel one occurrence or use **Cancel from here** for the remaining future dates of that destination. Recreate changed series to collect fresh approvals. Removing a manual profile places its pending jobs on hold. Previous receipts remain visible.

## Disconnecting an approved account

In **Connected accounts**, choose the network and expand the identity under **Approved on host**. Check the account, role, permissions and expiry. A workspace owner can choose **Disconnect here** and confirm. This blocks the current host approval in this workspace on this installation. The same or an earlier expiry for this identity stays blocked after a restart. A later independent host approval can allow new work. Disconnect separately at the social network to revoke provider access. A manual profile can still be used for reminders.

The worker checks pending identities at startup and every 15 seconds while active. A missing or invalid host grant puts that identity’s pending automatic deliveries on hold and invalidates their approvals. Each upload and post also has its own checks. A request that has already been sent may still complete. Inspect the receipt or reconcile it before retrying. Restoring access never reschedules a held job. Create a new delivery and approval.

The local tests use fake hosts and connections. Provider sign-in, remote revocation and live delivery require separate approval and testing.

## Boundaries

Each workspace stores profiles and jobs in its local SQLite database. Project sync does not transfer this queue. Manual targets never supply authorisation. A series stores its image once, with an independent due time and immutable review proof per job. Jobs still accept one JPEG or PNG. Multi-image, document and video publishing need further work.

Only an eligible publishing host can expose operator-approved grants. A grant identifies one network, account and subject. Additional operator namespaces are isolated from the default credentials. Ambiguous accounts, expired grants or a changed subject prevent delivery. Grant details shown in Connected accounts are local evidence. They are not a fresh provider sign-in or live permission check.

Consumer OAuth, registered callbacks, protected credential storage and provider-side revocation remain pending. Do not enter access tokens in the editor. The existing [publishing readiness checklist](publishing-readiness.md) applies before any separately authorised live work.

## Local verification

Run the following against an isolated loopback server with no social credentials. The browser suites need a freshly built frontend and host.

```sh
go test -tags server ./internal/publishing/...
node --test frontend/tests/socialSchedule.test.mjs
bash packaging/acceptance.sh social-profiles planner delivery-approval review-inbox touch-approval
```
