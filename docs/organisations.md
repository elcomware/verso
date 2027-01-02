# Accounts and organisations

Start the private account service as in [accounts.md](accounts.md). Back up the stopped account database and installed profile first. Startup migrates existing project ownership to the personal space with the same ID and preserves its reviews, revisions and media links. Use the pre-migration backup if rolling back. A private web host serves one installation. Do not share a running installation across customers.

1. With the account service configured, open Verso and sign in with Google to create a profile or resume it. Use the guest option for device-only work. Signing in never imports a guest's projects.
2. Use the workspace button in the sidebar. Create each organisation with its own name, initial language and time zone. Switching first saves the current draft, checks the new membership and reopens the correct local database. Reload any older tabs.
3. Owners can invite an existing verified Verso address as editor, reviewer or brand manager. The invited user accepts or declines inside Verso. New invitations expire after seven days by the account-service clock; owners can renew a pending invitation for a further seven days (including legacy invitations with no expiry). Renewal never grants access by itself and does not change the role. Expired invitations remain visible and can be declined or cancelled. The service sends no invitation email. The owner can change a role or remove a member. Another organisation with the same project ID cannot open that document.
4. When the private project pilot is enabled, open **Sync project** under the title to share that project with the organisation's eligible editors. Review conflicts before choosing a version. Audio and video originals have a separate transfer control. Personal review invitations and private brand resources are excluded from client spaces.
5. An outage keeps the last authorised profile and its local drafts available until session expiry. Returning online refreshes access. Opening a different workspace needs a live check. Removing membership restricts the next online request. It cannot erase a former member's offline copies.

Desktop and mobile use a local SQLite database per selected space. The private web preview uses the same installation model. Account membership, entitlements and device sessions remain authoritative on the account service. A public multi-user web application requires separate authenticated browser sessions and server-side data isolation before release. PostgreSQL is a future hosting option. The current service runs SQLite.

## Share a review with one organisation member

When private project sync is enabled, an owner or editor can share selected images from a synced design. Open **Project options → Sync project → Share selected pages**. Enter the email of an active reviewer in the current organisation. Select up to four pages and an expiry of one hour, one day or one week. Choose **Grant access**. No email is sent.

The reviewer switches to that organisation and opens **Shared with me**. Only the sender and selected reviewer see the grant. The review contains flattened previews. Reviewers receive no project, source files, downloadable originals or access to another installation's job queue. Private account-brand designs remain excluded. Personal invitations stay in the personal workspace.

The sender can revoke access under **Projects → Shared with me**. Expiry, a new synced revision, removal or a role change ends access. A new invitation is required after rejoining. The service checks membership every time the list or image is requested. A visible preview refreshes access every 20 seconds. An already viewed image can still be captured by the viewer.

## Verification

Build the browser client, account service and private loopback host. Run the Go tests in internal/adapters/accounts, internal/adapters/accountbridge and internal/ports/projectsync, then run `bash packaging/checks/acceptance.sh organisations workspace-actions`. The organisations suite uses a local Google fixture and isolated profiles. It covers two installations, two organisations with the same project ID, invitations, selected-page reviews and removal. No social provider, real email delivery, external storage or hardware is used.

## Guest work on a shared local installation

When local named profiles already exist, Continue as guest opens a separate durable guest store instead of a named profile or a client workspace. The guest account menu asks before leaving. A user can save a **self-contained single poster** to an explicitly selected named local profile; the guest original remains, and a repeat of the same immutable project identity cannot overwrite or duplicate the destination copy. Other formats, linked media, installed packs, custom fonts, private or review-bound content require the existing editable project export/import path. Local profiles separate the project's data store and search, not OS-user authentication; use separate OS accounts for access confidentiality between untrusted people.
